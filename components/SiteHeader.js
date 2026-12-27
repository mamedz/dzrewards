"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase, isPreviewAuthDisabled } from "../lib/supabase";
import { useLocale } from "./LocaleProvider";

const links = [
  { href: "/", label: "الرئيسية" },
  { href: "/offers", label: "العروض والمهام" },
  { href: "/wallet", label: "المحفظة" },
  { href: "/withdrawals", label: "السحب" },
  { href: "/referrals", label: "الإحالات" },
  { href: "/dashboard", label: "لوحة التحكم" },
  { href: "/profile", label: "الملف الشخصي" },
  { href: "/community", label: "غرفة المجتمع" },
  { href: "/support", label: "مراسلة الإدارة" },
  { href: "/about", label: "من نحن" },
  { href: "/contact", label: "اتصل بنا" },
];

export default function SiteHeader() {
  const { locale, setLocale, t } = useLocale();
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isPreviewAuthDisabled) {
      setUser({ user_metadata: { username: "زائر المعاينة", full_name: "زائر المعاينة" } });
      setBalance(1250);
      setIsAdmin(false);
      setUnreadNotifications(0);
      setLoading(false);
      return;
    }
    let active = true;
    async function load() {
      const { data } = await supabase.auth.getUser();
      const current = data?.user || null;
      if (!active) return;
      setUser(current);
      if (current) {
        const [{ data: tx }, { data: admin }] = await Promise.all([
          supabase.from("wallet_transactions").select("transaction_type, amount, description").eq("user_id", current.id),
          supabase.rpc("is_current_user_admin")
        ]);
        if (!active) return;
        const total = (tx || []).filter(item => !String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
          const amount = Number(item.amount) || 0;
          return sum + (item.transaction_type === "credit" ? amount : -amount);
        }, 0);
        setBalance(total);
        setIsAdmin(admin === true);
        const { count } = await supabase.from("user_notifications").select("id", { count: "exact", head: true }).eq("user_id", current.id).eq("is_read", false);
        if (active) setUnreadNotifications(count || 0);
      } else {
        setBalance(0);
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

  useEffect(() => { setMenuOpen(false); setNotificationOpen(false); }, [pathname]);

  async function toggleNotifications() {
    const next = !notificationOpen;
    setNotificationOpen(next);
    if (!next || !user) return;
    if (isPreviewAuthDisabled) { setRecentNotifications([]); setUnreadNotifications(0); return; }
    setNotificationsLoading(true);
    const { data, error } = await supabase.from("user_notifications")
      .select("id,title,message,notification_type,is_read,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(6);
    if (!error) setRecentNotifications(data || []);
    setNotificationsLoading(false);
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
    router.push("/notifications");
  }

  async function markAllNotificationsRead() {
    if (!user || isPreviewAuthDisabled) return;
    const { error } = await supabase.from("user_notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    if (!error) {
      setRecentNotifications(old => old.map(n => ({ ...n, is_read: true })));
      setUnreadNotifications(0);
    }
  }

  async function logout() {
    if (isPreviewAuthDisabled) { setUser(null); setMenuOpen(false); router.push("/login"); return; }
    await supabase.auth.signOut();
    setUser(null);
    setMenuOpen(false);
    router.push("/login");
    router.refresh();
  }

  const desktopLinks = [
    { href: "/dashboard", label: "لوحة التحكم", icon: "⌂" },
    { href: "/offers", label: "العروض", icon: "🎁" },
    { href: "/wallet", label: "المحفظة", icon: "▣" },
    { href: "/referrals", label: "الإحالات", icon: "♧" },
    { href: "/profile", label: "الملف الشخصي", icon: "♙" },
    { href: "/community", label: "المجتمع", icon: "☏" },
    { href: "/support", label: "المساعدة", icon: "?" },
  ];

  return (
    <>
    <aside className="desktop-sidebar">
      <Link href="/" className="sidebar-brand"><span className="sidebar-brand-mark">🎁</span><span>DZ <b>Rewards</b></span></Link>
      <nav className="desktop-sidebar-nav" aria-label="التنقل الرئيسي">
        {desktopLinks.map(item => <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}><span className="sidebar-nav-icon">{item.icon}</span><span>{t(item.label)}</span></Link>)}
      </nav>
      <Link href="/referrals" className="sidebar-referral"><span className="sidebar-referral-gift">🎁</span><strong>ادعُ أصدقاءك</strong><span>واربح نقاطاً إضافية</span><b>ابدأ الآن ←</b></Link>
    </aside>
    <header className="global-header">
      <div className="global-header-inner">
        <Link href="/" className="global-brand" aria-label="DZ Rewards الرئيسية">
          <span className="global-brand-mark">DZ</span>
          <span>DZ <b>REWARDS</b></span>
        </Link>

        <div className="global-header-actions">
          <select className="language-select" aria-label="Language" value={locale} onChange={(e) => setLocale(e.target.value)}><option value="ar">العربية</option><option value="fr">Français</option><option value="en">English</option></select>
          {user ? (
            <div className="notification-bell-wrap">
              <button type="button" className={`notification-bell ${notificationOpen ? "is-open" : ""}`} onClick={toggleNotifications} aria-label="الإشعارات" aria-expanded={notificationOpen}>
                <span aria-hidden="true">🔔</span>
                {unreadNotifications > 0 ? <span className="notification-bell-badge">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span> : null}
              </button>
              {notificationOpen ? (
                <>
                  <button className="notification-popover-backdrop" aria-label="إغلاق الإشعارات" onClick={() => setNotificationOpen(false)} />
                  <section className="notification-popover" aria-label="أحدث الإشعارات">
                    <div className="notification-popover-head"><strong>الإشعارات</strong><span>{unreadNotifications ? `${unreadNotifications} غير مقروء` : "كل شيء محدّث"}</span></div>
                    {notificationsLoading ? <p className="notification-popover-state">جارٍ تحميل الإشعارات...</p> : recentNotifications.length ? <div className="notification-popover-list">
                      {recentNotifications.map(item => (
                        <button type="button" key={item.id} className={`notification-popover-item ${item.is_read ? "" : "unread"}`} onClick={() => openNotification(item)}>
                          <span className="notification-item-icon">{item.notification_type === "task_completed" ? "🎉" : item.notification_type === "withdrawal_new" ? "💸" : item.notification_type === "withdrawal_update" ? "🏦" : item.notification_type === "admin_message" ? "🛡️" : "🔔"}</span>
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
          {user ? (
            <Link href="/wallet" className="global-balance" aria-label="رصيد النقاط في المحفظة">
              <span className="balance-icon">✦</span>
              <span className="balance-copy"><small>رصيدك</small><strong>{loading ? "..." : balance.toLocaleString("en-US")} <small>{t("نقطة")}</small></strong></span>
            </Link>
          ) : (
            <Link href="/login" className="global-login-link">{t("تسجيل الدخول")}</Link>
          )}

          <button type="button" className={`hamburger-btn ${menuOpen ? "is-open" : ""}`} onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen}>
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <>
          <button className="menu-backdrop" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)}></button>
          <nav className="global-menu" aria-label="القائمة الرئيسية">
            <div className="global-menu-heading">
              <div><small>{t("القائمة الرئيسية")}</small><strong>{user ? (user.user_metadata?.username || user.user_metadata?.full_name || "حسابي") : t("مرحباً بك في DZ Rewards")}</strong></div>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="إغلاق">×</button>
            </div>
            {links.map((item) => (
              <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}>{t(item.label)}</Link>
            ))}
            {user ? <Link href="/notifications" className="global-notifications-link">الإشعارات {unreadNotifications > 0 ? <span className="global-notifications-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span> : null}</Link> : null}
            {isAdmin ? <><Link href="/admin/withdrawals" className="admin-menu-link">لوحة الإدارة · DZ Rewards ✓</Link><Link href="/admin/messages" className="admin-menu-link">رسائل المستخدمين</Link><Link href="/admin/notifications" className="admin-menu-link">إرسال الإشعارات</Link></> : null}
            <div className="global-menu-footer">
              {user ? <button type="button" onClick={logout}>{t("تسجيل الخروج")}</button> : <Link href="/register">{t("إنشاء حساب جديد")}</Link>}
            </div>
          </nav>
        </>
      ) : null}
    </header>
    <nav className="mobile-bottom-nav" aria-label="التنقل للهاتف">
      {desktopLinks.slice(0,5).map(item => <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}><span>{item.icon}</span><small>{t(item.label)}</small></Link>)}
    </nav>
    </>
  );
}
