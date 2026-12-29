"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";
import AdPlacement from "../../components/AdPlacement";

const number = (value) => Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });

export default function DashboardPage() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const [user, setUser] = useState(null);
  const [avatar, setAvatar] = useState("");
  const [balance, setBalance] = useState(0);
  const [referralCount, setReferralCount] = useState(null);
  const [withdrawalCount, setWithdrawalCount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [offerTasks, setOfferTasks] = useState([]);
  const [suggestedOffers, setSuggestedOffers] = useState([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [banners, setBanners] = useState([]);
  const [activeBanner, setActiveBanner] = useState(0);
  const [referralLink, setReferralLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) { router.replace("/login"); return; }
      const current = data.user;
      if (active) setUser(current);

      const [{ data: adminStatus }, { data: records, error: recordsError }, { data: taskRecords }, { data: profile }, { count: referrals, error: referralsError }, { count: withdrawals, error: withdrawalsError }, { data: codeData }] = await Promise.all([
        supabase.rpc("is_current_user_admin"),
        supabase.from("wallet_transactions").select("id,transaction_type,amount,description,created_at").eq("user_id", current.id).order("created_at", { ascending: false }),
        supabase.from("offer_completion_tracking").select("id,offer_name,status,points,started_at,confirmed_at,updated_at").eq("user_id", current.id).order("updated_at", { ascending: false }).limit(30),
        supabase.from("profiles").select("avatar_url").eq("id", current.id).maybeSingle(),
        supabase.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_user_id", current.id),
        supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("user_id", current.id),
        supabase.rpc("ensure_my_referral_code")
      ]);
      if (!active) return;
      setIsAdmin(adminStatus === true);
      setAvatar(profile?.avatar_url || current.user_metadata?.avatar_url || "");
      const list = recordsError ? [] : (records || []);
      const total = list.filter(item => !String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
        const amount = Number(item.amount) || 0;
        return sum + (item.transaction_type === "credit" ? amount : -amount);
      }, 0);
      setBalance(total);
      setTransactions(list);
      setOfferTasks(taskRecords || []);
      setReferralCount(referralsError ? null : (referrals || 0));
      setWithdrawalCount(withdrawalsError ? null : (withdrawals || 0));
      if (codeData) setReferralLink(window.location.origin + "/register?ref=" + encodeURIComponent(codeData));
      setLoading(false);
    }
    loadDashboard();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    let active = true;
    async function loadSuggestedOffers() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token;
        if (!token) { if (active) setOffersLoading(false); return; }
        const response = await fetch("/api/offerwall-unified", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store"
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || "تعذر تحميل العروض");
        if (active) setSuggestedOffers(Array.isArray(payload?.offers) ? payload.offers.slice(0, 3) : []);
      } catch {
        if (active) setSuggestedOffers([]);
      } finally {
        if (active) setOffersLoading(false);
      }
    }
    loadSuggestedOffers();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc("get_active_dz_banners").then(({ data, error }) => {
      if (active && !error) setBanners(Array.isArray(data) ? data : []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => setActiveBanner(current => (current + 1) % banners.length), 5000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const completedTasks = useMemo(() => offerTasks.filter(item => item.status === "completed").length, [offerTasks]);
  const completedToday = useMemo(() => offerTasks.filter(item => item.status === "completed" && new Date(item.confirmed_at || item.updated_at || item.started_at || 0).toDateString() === new Date().toDateString()).length, [offerTasks]);
  const recentActivity = useMemo(() => [
    ...transactions.slice(0, 8).map(item => ({
      key: "tx-" + item.id,
      title: (() => {
        const description = String(item.description || "").trim();
        const looksLikeId = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(description) || /^[0-9a-f]{16,}$/i.test(description);
        return !description || looksLikeId
          ? (item.transaction_type === "credit" ? "مكافأة وإضافة نقاط" : "خصم نقاط")
          : description;
      })(),
      detail: (item.transaction_type === "credit" ? "+" : "−") + number(item.amount) + " نقطة",
      status: item.transaction_type === "credit" ? "credit" : "debit",
      date: item.created_at,
      href: "/wallet#transaction-" + item.id
    })),
    ...offerTasks.slice(0, 8).map(item => ({
      key: "task-" + item.id,
      title: item.offer_name || "عرض أو مهمة",
      detail: item.status === "completed" ? "مكتمل" : item.status === "rejected" ? "مرفوض" : item.status === "reversed" ? "تم عكس المكافأة" : "قيد المراجعة",
      status: item.status === "completed" ? "credit" : "pending",
      date: item.updated_at || item.confirmed_at || item.started_at,
      href: "/offers?view=mine"
    }))
  ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 4), [transactions, offerTasks]);

  async function copyReferral() {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      router.push("/referrals");
    }
  }

  if (loading) return <main className="container dashboard-page dz-home-dashboard"><div className="dz-dashboard-loading">{t("جارٍ تحميل لوحة التحكم...")}</div></main>;

  const username = user?.user_metadata?.username || user?.user_metadata?.full_name || user?.email?.split("@")[0] || t("عضو DZ Rewards");
  const initials = String(username).trim().charAt(0).toUpperCase() || "D";
  const banner = banners[activeBanner];

  return (
    <main className="container dashboard-page dz-home-dashboard">
      <section className="dz-dash-welcome">
        <div className="dz-dash-welcome-copy">
          <span className="dz-dash-eyebrow">DZ REWARDS · MEMBER AREA</span>
          <h1>{t("مرحباً بعودتك")}, <em>{username}</em> 👋</h1>
          <p>{t("استكمل العروض والمهام واربح المزيد من النقاط.")}</p>
        </div>
        {avatar ? <img className="dz-dash-avatar" src={avatar} alt={t("الصورة الشخصية")} /> : <div className="dz-dash-avatar dz-dash-avatar-fallback">{initials}</div>}
      </section>

      <section className="dz-dash-stats" aria-label={t("إحصائيات الحساب")}>
        <Link href="/wallet" className="dz-dash-stat balance"><span className="dz-dash-stat-icon">◉</span><small>{t("رصيدك الحالي")}</small><strong>{number(balance)} <i>{t("نقطة")}</i></strong></Link>
        <Link href="/referrals" className="dz-dash-stat referrals"><span className="dz-dash-stat-icon">♧</span><small>{t("إجمالي الإحالات")}</small><strong>{referralCount === null ? "—" : number(referralCount)}</strong></Link>
        <Link href="/withdrawals" className="dz-dash-stat withdrawals"><span className="dz-dash-stat-icon">➜</span><small>{t("السحوبات")}</small><strong>{withdrawalCount === null ? "—" : number(withdrawalCount)}</strong></Link>
        <Link href="/offers?view=mine" className="dz-dash-stat completed"><span className="dz-dash-stat-icon">♙</span><small>{t("العروض المنجزة")}</small><strong>{number(completedTasks)}</strong></Link>
      </section>

      <section className="dz-dash-banner" aria-label="العروض المميزة">
        {banner?.image_url ? (
          <a href={banner.link_url || "/offers"} target={banner.link_url ? "_blank" : undefined} rel="noopener noreferrer">
            <img src={banner.image_url} alt={banner.alt_text || banner.title || "DZ Rewards"} />
          </a>
        ) : (
          <div className="dz-dash-banner-fallback">
            <div><span>عروض وفرص جديدة</span><h2>أكمل العروض واربح نقاطاً أكثر!</h2><p>اكتشف الفرص المتاحة وابدأ جمع مكافآتك.</p><Link href="/offers">استكشف العروض الآن <b>←</b></Link></div>
            <span className="dz-dash-banner-art" aria-hidden="true">🎁</span>
          </div>
        )}
        {banners.length > 1 ? <div className="dz-dash-banner-dots">{banners.map((item, index) => <button key={item.id || index} type="button" aria-label={"البنر " + (index + 1)} className={index === activeBanner ? "active" : ""} onClick={() => setActiveBanner(index)} />)}</div> : null}
      </section>

      <section className="dz-dash-main-grid">
        <article className="dz-dash-panel dz-dash-referral">
          <div className="dz-dash-panel-heading"><span className="dz-dash-panel-icon">♧</span><div><h2>{t("رابط الإحالة الخاص بك")}</h2><p>{t("ادعُ أصدقاءك واكسب نقاطاً إضافية.")}</p></div></div>
          {referralLink ? <><div className="dz-dash-referral-link" dir="ltr">{referralLink}</div><button type="button" onClick={copyReferral}>{copied ? "تم نسخ الرابط ✓" : "نسخ رابط الإحالة"}</button></> : <Link className="dz-dash-panel-link" href="/referrals">عرض رابط الإحالة وإحصائياته ←</Link>}
        </article>
        <article className="dz-dash-panel dz-dash-progress">
          <div className="dz-dash-panel-heading"><span className="dz-dash-panel-icon gold">◎</span><div><h2>{t("تقدمك في المنصة")}</h2><p>{t("تابع عروضك ومهامك المكتملة.")}</p></div></div>
          <div className="dz-dash-progress-number" dir="ltr"><strong>{number(completedToday)} / 3</strong><span>عروض مكتملة اليوم</span></div>
          <div className="dz-dash-progress-track"><span style={{ width: Math.min(100, completedToday / 3 * 100) + "%" }} /></div>
          <Link className="dz-dash-panel-link" href="/offers?view=mine">متابعة إنجازاتي ←</Link>
        </article>
      </section>

      <section className="dz-dash-bottom-actions">
        <Link href="/offers">🎁 {t("العروض")}</Link>
        <Link href="/tasks">✓ {t("مهامي")}</Link>
        <Link href="/withdrawals">↗ {t("السحب")}</Link>
        <Link href="/support">♧ {t("الدعم")}</Link>
      </section>

      <section className="dz-dash-lower-grid">
        <article className="dz-dash-panel dz-dash-activity">
          <div className="dz-dash-section-heading"><h2>◷ {t("آخر النشاطات")}</h2><Link href="/wallet">{t("عرض الكل")} ←</Link></div>
          {recentActivity.length ? <div className="dz-dash-activity-list">{recentActivity.map(item => <Link href={item.href} className="dz-dash-activity-row" key={item.key}><span className={"dz-dash-activity-mark " + item.status}>{item.status === "credit" ? "+" : item.status === "debit" ? "−" : "◷"}</span><span className="dz-dash-activity-copy"><strong>{item.title}</strong><small>{item.date ? new Date(item.date).toLocaleDateString(locale === "ar" ? "ar-DZ" : locale) : ""}</small></span><b className={item.status} dir="auto">{item.detail}</b></Link>)}</div> : <p className="dz-dash-empty">لا يوجد نشاط حديث حتى الآن؛ ابدأ باستكشاف العروض والمهام.</p>}
        </article>
        <article className="dz-dash-panel dz-dash-discover">
          <div className="dz-dash-section-heading"><h2>✦ {t("اكتشف طرق الربح")}</h2><Link href="/offers">{t("كل العروض")} ←</Link></div>
          {offersLoading ? <p className="dz-dash-empty">جارٍ تحميل العروض المتاحة...</p> : suggestedOffers.length ? suggestedOffers.map(offer => <a href={offer.launchUrl || "/offers"} target={offer.launchUrl?.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="dz-dash-discover-item" key={offer.id}>
            {offer.image ? <img className="dz-dash-offer-image" src={offer.image} alt="" /> : <span className={"dz-dash-discover-icon " + (offer.kind === "surveys" ? "survey" : offer.kind === "tasks" ? "task" : "game")}>{offer.kind === "surveys" ? "▤" : offer.kind === "tasks" ? "✓" : "🎮"}</span>}
            <span><strong>{offer.name}</strong><small>{offer.kind === "surveys" ? "استطلاع" : offer.kind === "tasks" ? "مهمة" : "عرض"} · +{number(offer.reward)} نقطة</small></span><b>←</b>
          </a>) : <><p className="dz-dash-empty">لا توجد عروض متاحة حالياً لجهازك أو بلدك.</p><Link className="dz-dash-panel-link" href="/offers">تحقق من صفحة العروض ←</Link></>}
        </article>
      </section>

      <AdPlacement placementKey="dashboard_bottom" allowAdSense={false} />
      {isAdmin ? <Link className="dz-dash-admin-link" href="/admin/withdrawals">⌘ {t("لوحة الإدارة")}</Link> : null}
    </main>
  );
}
