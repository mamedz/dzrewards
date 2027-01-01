"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { useLocale } from "./LocaleProvider";
import { BrandLogo } from "./BrandProvider";

const iconDefaults = { "/":"🏠", "/offers":"🎁", "/tasks":"📋", "/wallet":"👛", "/withdrawals":"💸", "/referrals":"👥", "/dashboard":"📊", "/profile":"👤", "/about":"ℹ️", "/contact":"✉️", "/support":"🛟", "/notifications":"🔔" };

const links = [
  { href: "/", label: "الصفحة الرئيسية" },
  { href: "/offers", label: "العروض" },
  { href: "/tasks", label: "المهام" },
  { href: "/wallet", label: "المحفظة" },
  { href: "/withdrawals", label: "السحب" },
  { href: "/referrals", label: "الإحالات" },
  { href: "/dashboard", label: "لوحة التحكم" },
  { href: "/profile", label: "الملف الشخصي" },
  { href: "/about", label: "من نحن" },
  { href: "/support", label: "الدعم الفني" },
  { href: "/contact", label: "اتصل بنا" },
];

export default function SiteHeader() {
  const { locale, setLocale, t } = useLocale();
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [menuRecent, setMenuRecent] = useState([]);
  const [completedOffers, setCompletedOffers] = useState(0);
  const [referralCount, setReferralCount] = useState(null);
  const [withdrawalCount, setWithdrawalCount] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userAvatar, setUserAvatar] = useState("");
  const isOwner = user?.id === "759cc57e-4808-4513-9bbe-7d3772cd03a3";
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuLinks, setMenuLinks] = useState(links);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function load() {
      const { data } = await supabase.auth.getUser();
      const current = data?.user || null;
      if (!active) return;
      setUser(current);
      if (current) {
        const [{ data: tx }, { data: admin }, { data: recent }, { data: withdrawals }, { data: offerActivityRows }, { count: completedCount }, { count: referrals, error: referralsError }, { count: withdrawalRequests, error: withdrawalsError }] = await Promise.all([
          supabase.from("wallet_transactions").select("transaction_type, amount, description").eq("user_id", current.id),
          supabase.rpc("is_current_user_admin"),
          supabase.from("wallet_transactions").select("id,transaction_type,amount,description,created_at").eq("user_id", current.id).order("created_at", { ascending: false }).limit(5),
          supabase.from("withdrawal_requests").select("id,amount_points,payout_method,status,created_at").eq("user_id", current.id).order("created_at", { ascending: false }).limit(5),
          supabase.from("offer_completion_tracking").select("id,offer_id,offer_name,status,points,provider,started_at,confirmed_at,updated_at").eq("user_id", current.id).order("updated_at", { ascending: false }).limit(5),
          supabase.from("offer_completion_tracking").select("id", { count: "exact", head: true }).eq("user_id", current.id).eq("status", "completed"),
          supabase.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_user_id", current.id),
          supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("user_id", current.id)
        ]);
        if (!active) return;
        const total = (tx || []).filter(item => !String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
          const amount = Number(item.amount) || 0;
          return sum + (item.transaction_type === "credit" ? amount : -amount);
        }, 0);
        setBalance(total);
        const walletActivity = (recent || []).map(item => {
          const rawDescription = String(item.description || "").trim();
          const containsTechnicalId = /(?:^|[^0-9a-f])[0-9a-f]{8}-[0-9a-f-]{27,}(?:$|[^0-9a-f])/i.test(rawDescription) || /^[0-9a-f]{16,}$/i.test(rawDescription);
          const isCredit = item.transaction_type === "credit";
          const cleanDescription = rawDescription
            .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/ig, "")
            .replace(/[0-9a-f]{20,}/ig, "")
            .replace(/^[\s:|–—-]+|[\s:|–—-]+$/g, "")
            .trim();
          const readableTitle = !rawDescription || containsTechnicalId || !cleanDescription
            ? (isCredit ? "مكافأة وإضافة نقاط" : "عملية خصم نقاط")
            : cleanDescription;
          return {
            id: "wallet-" + item.id,
            rawId: item.id,
            title: readableTitle,
            amount: Number(item.amount || 0),
            kind: isCredit ? "credit" : "debit",
            icon: isCredit ? "🎁" : "➖",
            created_at: item.created_at,
            detail: isCredit ? "تمت إضافة النقاط" : "تم خصم النقاط"
          };
        });
        const withdrawalActivity = (withdrawals || []).map(item => ({
          id: "withdrawal-" + item.id,
          rawId: item.id,
          title: "طلب السحب — " + (item.status === "paid" ? "تم الدفع" : item.status === "approved" ? "تمت الموافقة" : item.status === "rejected" ? "مرفوض" : "قيد المراجعة"),
          amount: Number(item.amount_points || 0),
          kind: "withdrawal",
          icon: "💳",
          created_at: item.created_at,
          detail: (item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي") + " · " + Number(item.amount_points || 0).toLocaleString("en-US") + " نقطة"
        }));
        const offerActivity = (offerActivityRows || []).map(item => ({
          id: "offer-" + item.id,
          rawId: item.id,
          offerId: item.offer_id,
          title: "العرض: " + (String(item.offer_name || "").trim() || "عرض مكتمل"),
          amount: Number(item.points || 0),
          kind: "offer",
          icon: "🎁",
          created_at: item.updated_at || item.confirmed_at || item.started_at,
          detail: item.status === "completed" ? "مكتمل" : item.status === "reversed" ? "تم عكس المكافأة" : item.status === "rejected" ? "مرفوض" : "قيد الإنجاز"
        }));
        setMenuRecent([...walletActivity, ...withdrawalActivity, ...offerActivity].sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).slice(0,3));
        setCompletedOffers(completedCount || 0);
        setReferralCount(referralsError ? null : (referrals || 0));
        setWithdrawalCount(withdrawalsError ? null : (withdrawalRequests || 0));
        setIsAdmin(admin === true);
        const { data: profile } = await supabase.from("profiles").select("avatar_url").eq("id", current.id).maybeSingle();
        if (active) setUserAvatar(profile?.avatar_url || current.user_metadata?.avatar_url || "");
        const { count } = await supabase.from("user_notifications").select("id", { count: "exact", head: true }).eq("user_id", current.id).eq("is_read", false);
        if (active) setUnreadNotifications(count || 0);
      } else {
        setBalance(0);
        setMenuRecent([]);
        setCompletedOffers(0);
        setReferralCount(0);
        setWithdrawalCount(0);
        setUserAvatar("");
        setIsAdmin(false);
        setUnreadNotifications(0);
      }
      setLoading(false);
    }
    load();
    const { data: listener } = supabase.auth.onAuthStateChange(() => { load(); });
    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    supabase.rpc("get_dz_page_layout_settings").then(({ data, error }) => {
      if (!active || error || !Array.isArray(data?.menu) || !data.menu.length) return;
      const configured = data.menu
        .filter(item => item && item.visible !== false && typeof item.href === "string")
        .sort((a,b) => (Number(a.order)||0) - (Number(b.order)||0))
        .map(item => {
          const original = links.find(link => link.href === item.href);
          const safeCustom = item.custom === true && typeof item.href === "string" && /^\/[a-zA-Z0-9/_-]*$/.test(item.href);
          if (!original && !safeCustom) return null;
          return { ...(original || {}), href:item.href, label: typeof item.label === "string" && item.label.trim() ? item.label : (original?.label || item.href), icon: typeof item.icon === "string" && item.icon ? item.icon : (iconDefaults[item.href] || "🔹") };
        })
        .filter(Boolean);
      if (active && configured.length) setMenuLinks(configured);
    });
    return () => { active = false; };
  }, []);


  // Keep the notification badge live while the user is signed in.
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel("user-notifications-" + user.id)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "user_notifications",
        filter: "user_id=eq." + user.id
      }, async () => {
        const { count, error } = await supabase
          .from("user_notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("is_read", false);
        if (!error) setUnreadNotifications(count || 0);
        if (notificationOpen) {
          const { data } = await supabase.from("user_notifications")
            .select("id,title,message,notification_type,related_reference,is_read,created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(8);
          if (data) setRecentNotifications(data);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, notificationOpen]);

  useEffect(() => { setMenuOpen(false); setNotificationOpen(false); }, [pathname]);

  async function toggleNotifications() {
    const next = !notificationOpen;
    setNotificationOpen(next);
    if (!next) return;
    if (!user) {
      setNotificationError("يرجى تسجيل الدخول لعرض إشعاراتك.");
      return;
    }
    setNotificationsLoading(true);
    setNotificationError("");
    try {
      const { data, error } = await supabase.from("user_notifications")
        .select("id,title,message,notification_type,related_reference,is_read,created_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(8);
      if (error) throw error;
      setRecentNotifications(data || []);
      const unread = (data || []).filter(item => !item.is_read).length;
      // Keep the badge count in sync with the full unread count.
      const { count, error: countError } = await supabase.from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id).eq("is_read", false);
      if (!countError) setUnreadNotifications(count || unread);
    } catch (error) {
      console.error("Failed to load notifications:", error);
      setNotificationError("تعذّر تحميل الإشعارات. حاول مجدداً.");
    } finally {
      setNotificationsLoading(false);
    }
  }

  async function openNotification(item) {
    if (!item.is_read) {
      const { error } = await supabase.from("user_notifications").update({ is_read: true }).eq("id", item.id);
      if (!error) {
        setRecentNotifications(old => old.map(n => n.id === item.id ? { ...n, is_read: true } : n));
        setUnreadNotifications(count => Math.max(0, count - 1));
      }
    }
    setNotificationOpen(false);

    // Owner notifications should open the exact administration area that needs action.
    if (isOwner) {
      const kind = String(item.notification_type || "").toLowerCase();
      const title = String(item.title || "").toLowerCase();
      const body = String(item.message || "").toLowerCase();
      const context = kind + " " + title + " " + body;
      const userIdMatch = String(item.related_reference || "").match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) || context.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
      if (/support|message|رسالة|دعم|محادث/.test(context)) {
        router.push(userIdMatch ? "/admin/messages?user=" + encodeURIComponent(userIdMatch[0]) : "/admin/messages");
        return;
      }
      if (/withdraw|payout|سحب|طلب.*دفع/.test(context)) {
        router.push("/admin/withdrawals?view=pending");
        return;
      }
      if (/task|proof|submission|مهم[هة]|إثبات|إنجاز/.test(context)) {
        router.push("/admin/tasks");
        return;
      }
    }
    router.push("/notifications");
  }

  async function markAllNotificationsRead() {
    if (!user) return;
    const { error } = await supabase.from("user_notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    if (!error) {
      setRecentNotifications(old => old.map(n => ({ ...n, is_read: true })));
      setUnreadNotifications(0);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setMenuOpen(false);
    router.replace("/");
    router.refresh();
  }

  return (
    <header className="global-header">
      <div className="global-header-inner">
        <Link href="/" className="global-brand" aria-label="DZ Rewards الرئيسية">
          <BrandLogo className="global-brand-logo" alt="DZ Rewards — منصة المكافآت الجزائرية" />
        </Link>

        <nav className="dz-desktop-nav" aria-label="التنقل الرئيسي">
          {[{href:"/",label:"الرئيسية"},{href:"/offers",label:"العروض"},{href:"/tasks",label:"المهام"},{href:"/withdrawals",label:"السحب"},{href:"/referrals",label:"الإحالات"},{href:"/support",label:"المساعدة"}].map((item,index)=><Link key={item.label+index} href={item.href} className={pathname===item.href ? "active" : ""}>{item.label}</Link>)}
        </nav>
        <div className="global-header-actions">
          <button type="button" className={`hamburger-btn ${menuOpen ? "is-open" : ""}`} onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen}>
            <span></span><span></span><span></span>
          </button>
          {!user ? (
            <Link href="/" className="dz-public-header-brand" aria-label="DZ Rewards الرئيسية">
              <BrandLogo compact className="dz-public-header-logo" alt="DZ Rewards" />
              <span><strong>DZ Rewards</strong><small>منصة المكافآت الجزائرية</small></span>
            </Link>
          ) : null}
          {user ? (
            <Link href="/wallet" className="global-balance" aria-label="رصيد النقاط في المحفظة">
              <span className="balance-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><ellipse cx="13" cy="23" rx="9" ry="4" fill="#b97808"/><path d="M4 19v4c0 2.2 4 4 9 4s9-1.8 9-4v-4" fill="#d99a13" stroke="#ffe17a" strokeWidth="1.2"/><ellipse cx="13" cy="19" rx="9" ry="4" fill="#ffcf3e" stroke="#fff0a0" strokeWidth="1.2"/><path d="M14 13v4c0 2 3 3.5 7 3.5s7-1.5 7-3.5v-4" fill="#b97808" stroke="#e7ad28" strokeWidth="1.2"/><ellipse cx="21" cy="13" rx="7" ry="3.5" fill="#ffdc57" stroke="#fff0a0" strokeWidth="1.2"/><path d="M14 7v4c0 2 3 3.5 7 3.5s7-1.5 7-3.5V7" fill="#c8870b" stroke="#f5c84a" strokeWidth="1.2"/><ellipse cx="21" cy="7" rx="7" ry="3.5" fill="#ffe36b" stroke="#fff2ae" strokeWidth="1.2"/></svg></span>
              <span className="balance-copy"><small>رصيدك</small><strong>{loading ? "..." : balance.toLocaleString("en-US")} <small>{t("نقطة")}</small></strong></span>
            </Link>
          ) : (
            <Link href="/login" className="global-login-link">{t("تسجيل الدخول")}</Link>
          )}
          {user ? (
            <div className="notification-bell-wrap">
              <button type="button" className={`notification-bell ${notificationOpen ? "is-open" : ""}`} onClick={toggleNotifications} aria-label="الإشعارات" aria-expanded={notificationOpen}>
                <svg className="notification-bell-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
                {unreadNotifications > 0 ? <span className="notification-bell-badge">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span> : null}
              </button>
              {notificationOpen ? (
                <>
                  <button className="notification-popover-backdrop" aria-label="إغلاق الإشعارات" onClick={() => setNotificationOpen(false)} />
                  <section className="notification-popover" aria-label="أحدث الإشعارات">
                    <div className="notification-popover-head"><strong>الإشعارات</strong><span>{unreadNotifications ? `${unreadNotifications} غير مقروء` : "كل شيء محدّث"}</span></div>
                    {notificationError ? <p className="notification-popover-state notification-popover-error">{notificationError}</p> : notificationsLoading ? <p className="notification-popover-state">جارٍ تحميل الإشعارات...</p> : recentNotifications.length ? <div className="notification-popover-list">
                      {recentNotifications.map(item => (
                        <button type="button" key={item.id} className={`notification-popover-item ${item.is_read ? "" : "unread"}`} onClick={() => openNotification(item)}>
                          <span className="notification-item-icon">{item.notification_type === "task_completed" ? "🎉" : "🔔"}</span>
                          <span className="notification-item-copy"><strong>{item.title}</strong><small>{item.message}</small><time>{new Date(item.created_at).toLocaleString("ar-DZ")}</time></span>
                          {!item.is_read ? <i aria-label="غير مقروءة" /> : null}
                        </button>
                      ))}
                    </div> : <p className="notification-popover-state">لا توجد إشعارات حتى الآن.</p>}
                    <div className="notification-popover-footer">
                      {unreadNotifications > 0 ? <button type="button" onClick={markAllNotificationsRead}>تحديد الكل كمقروء</button> : <span />}
                      <Link href="/notifications" onClick={() => setNotificationOpen(false)}>عرض كل الإشعارات ←</Link>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {menuOpen ? (
        <>
          <button className="menu-backdrop" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)}></button>
          <nav className={`global-menu ${!user ? "global-menu-public" : ""}`} aria-label="القائمة الرئيسية">
            <div className="global-menu-heading">
              <div className="global-menu-user-identity">{user ? (userAvatar ? <img className="global-menu-user-avatar" src={userAvatar} alt="الصورة الشخصية" /> : <span className="global-menu-user-avatar global-menu-user-avatar-fallback">{(user.user_metadata?.username || user.user_metadata?.full_name || "ح").trim().charAt(0).toUpperCase()}</span>) : <BrandLogo compact className="global-menu-brand-logo" alt="شعار DZ Rewards" />}<span className="global-menu-heading-copy">{user ? <strong className="global-menu-user-name">{user.user_metadata?.username || user.user_metadata?.full_name || "حسابي"}</strong> : null}{isOwner ? <em className="owner-crown-badge">✦ OWNER</em> : null}</span></div>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="إغلاق">×</button>
            </div>
            {user ? (
              <>
                <section className="dz-menu-stats" aria-label="إحصائيات الحساب">
                  <div><small>رصيد النقاط</small><strong>{balance.toLocaleString("en-US")}</strong></div>
                  <div><small>العروض المكتملة</small><strong>{completedOffers}</strong></div>
                  <div><small>إجمالي الإحالات</small><strong>{referralCount === null ? "—" : referralCount.toLocaleString("en-US")}</strong></div>
                  <div><small>السحوبات</small><strong>{withdrawalCount === null ? "—" : withdrawalCount.toLocaleString("en-US")}</strong></div>
                </section>
                <section className="dz-menu-activity">
                  <h3>نشاطك الأخير <span>♙</span></h3>
                  {menuRecent.length ? menuRecent.map(item => <Link href={item.kind === "withdrawal" ? "/withdrawals#withdrawal-" + item.rawId : item.kind === "offer" ? "/offers?view=mine" : "/wallet#transaction-" + item.rawId} className={"dz-menu-activity-row " + item.kind} key={item.id} aria-label={"عرض تفاصيل " + item.title}>
                    <span className="dz-menu-activity-icon" aria-hidden="true">{item.icon}</span>
                    <strong>{item.title}</strong>
                    <span className={"dz-menu-activity-amount " + item.kind}>{item.kind === "withdrawal" ? item.detail : (item.kind === "credit" ? "+" : "−") + item.amount.toLocaleString("en-US") + " نقطة"}</span>
                  </Link>) : <p>لا يوجد نشاط حديث حتى الآن</p>}
                </section>
                <div className="dz-menu-shortcuts">
                  {(() => {
                    const core = [
                      { href: "/", label: "الرئيسية", icon: "🏠" },
                      { href: "/offers", label: "العروض", icon: "🎁" },
                      { href: "/tasks", label: "المهام", icon: "📋" },
                      { href: "/wallet", label: "المحفظة وسجل النقاط", icon: "👛" },
                      { href: "/withdrawals", label: "السحب وسجل الطلبات", icon: "💸" },
                      { href: "/referrals", label: "الإحالات", icon: "👥" },
                      { href: "/dashboard", label: "لوحة التحكم", icon: "📊" },
                      { href: "/profile", label: "الملف الشخصي والإعدادات", icon: "👤" },
                      { href: "/notifications", label: "الإشعارات", icon: "🔔" },
                      { href: "/support", label: "الدعم الفني", icon: "🛟" },
                      { href: "/about", label: "من نحن", icon: "ℹ️" },
                      { href: "/contact", label: "اتصل بنا", icon: "✉️" }
                    ];
                    const configured = [...menuLinks, ...core].filter(item => item.href !== "/community");
                    const unique = configured.filter((item, index, all) => all.findIndex(other => other.href === item.href) === index);
                    const normalized = unique.map(item => ({
                      ...item,
                      label: item.href === "/offers" ? "العروض" : item.href === "/tasks" ? "المهام" : item.label
                    }));
                    const ordered = normalized.sort((a, b) => {
                      const priority = { "/": 0, "/offers": 1, "/tasks": 2 };
                      const pa = priority[a.href] ?? 10;
                      const pb = priority[b.href] ?? 10;
                      return pa - pb;
                    });
                    return ordered.map(item => <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}><span>{item.icon || "🔹"}</span>{item.label}{item.href === "/notifications" && unreadNotifications > 0 ? <i>{unreadNotifications}</i> : null}</Link>);
                  })()}
                  {isOwner ? <Link href="/admin/owner" className="admin-menu-link"><span>✦</span>مركز تحكم المالك</Link> : null}
                </div>
              </>
            ) : [
              { href: "/", label: "الصفحة الرئيسية", icon: "⌂" },
              { href: "/#payouts", label: "طرق السحب", icon: "▤" },
              { href: "/#how-it-works", label: "كيف تعمل المنصة؟", icon: "ⓘ" },
              { href: "/about", label: "من نحن", icon: "✦" },
              { href: "/contact", label: "اتصل بنا", icon: "✉" }
            ].map((item) => (
              <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}><span className="global-menu-item-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span></Link>
            ))}
            <div className="global-menu-language">
              <label htmlFor="global-menu-language-select">لغة الموقع</label>
              <select id="global-menu-language-select" className="language-select" aria-label="لغة الموقع" value={locale} onChange={(e) => setLocale(e.target.value)}>
                <option value="ar">العربية (AR)</option>
                <option value="fr">Français (FR)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
            <div className="global-menu-footer">
              {user ? <button type="button" onClick={logout}>{t("تسجيل الخروج")}</button> : <div className="global-menu-public-actions"><Link href="/register">ابدأ الآن مجاناً</Link><Link href="/login">تسجيل الدخول</Link></div>}
            </div>
          </nav>
        </>
      ) : null}

      {user ? (
      <nav className="dz-mobile-bottom-nav" aria-label="التنقل السفلي">
        <Link href={user ? "/dashboard" : "/"} className={pathname === "/" || pathname === "/dashboard" ? "active" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg><small>الرئيسية</small></Link>
        <Link href="/offers" className={pathname === "/offers" ? "active" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12v9H4v-9M2 7h20v5H2zM12 7v14M7 7a2.5 2.5 0 1 1 5 0M12 7a2.5 2.5 0 1 1 5 0"/></svg><small>العروض</small></Link>
        <Link href="/tasks" className={pathname === "/tasks" ? "active" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m7 12 3 3 7-7"/></svg><small>المهام</small></Link>
        <Link href="/withdrawals" className={pathname === "/withdrawals" ? "active" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg><small>السحب</small></Link>
        <Link href="/referrals" className={pathname === "/referrals" ? "active" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M15 15c3.5-.5 6 1.5 6 5"/></svg><small>الإحالات</small></Link>
      </nav>
      ) : null}
    </header>
  );
}
