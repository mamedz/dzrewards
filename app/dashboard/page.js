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
      title: item.description || (item.transaction_type === "credit" ? "مكافأة وإضافة نقاط" : "خصم نقاط"),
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
    <main className="container dashboard-page dz-home-dashboard dz-reference-dashboard">
      <section className="dz-reference-dashboard-hero">
        <div className="dz-reference-dashboard-copy">
          <span className="dz-reference-kicker">DZ REWARDS</span>
          <h1>أهلاً {username}</h1>
          <p>أنجز العروض والمهام واربح النقاط.</p>
          <Link href="/offers" className="dz-reference-primary">اكتشف العروض <span>←</span></Link>
        </div>
        {avatar ? <img className="dz-dash-avatar" src={avatar} alt="الصورة الشخصية" /> : <div className="dz-dash-avatar dz-dash-avatar-fallback">{initials}</div>}
      </section>

      <section className="dz-reference-balance">
        <div><small>رصيدك الحالي</small><strong>{number(balance)} <i>نقطة</i></strong></div>
        <span className="dz-reference-coins" aria-hidden="true">🪙</span>
        <Link href="/withdrawals">سحب الأرباح</Link>
      </section>

      <nav className="dz-reference-shortcuts" aria-label="الخدمات">
        <Link href="/offers"><span aria-hidden="true">🎁</span>العروض</Link>
        <Link href="/tasks"><span aria-hidden="true">📋</span>المهام</Link>
        <Link href="/wallet"><span aria-hidden="true">👛</span>المحفظة</Link>
        <Link href="/support"><span aria-hidden="true">🛟</span>الدعم</Link>
      </nav>

      <AdPlacement placementKey="adsterra_square" allowAdSense={false} />

      <section className="dz-reference-offers-section">
        <div className="dz-reference-section-title"><h2>🔥 أهم العروض المتاحة</h2><Link href="/offers">عرض الكل ←</Link></div>
        {offersLoading ? <p className="dz-reference-empty">جارٍ تحميل العروض...</p> : suggestedOffers.length ? suggestedOffers.map(offer => (
          <a href={offer.launchUrl || "/offers"} target={offer.launchUrl?.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="dz-reference-offer-row" key={offer.id}>
            {offer.image ? <img src={offer.image} alt="" /> : <span className="dz-reference-offer-icon">{offer.kind === "surveys" ? "▤" : offer.kind === "tasks" ? "☑" : "🎮"}</span>}
            <span><strong>{offer.name}</strong><small>{offer.kind === "surveys" ? "استطلاع" : offer.kind === "tasks" ? "مهمة" : "عرض"}</small></span>
            <b>+{number(offer.reward)} نقطة</b>
          </a>
        )) : <div className="dz-reference-empty">لا توجد عروض متاحة حالياً. <Link href="/offers">تحديث العروض</Link></div>}
      </section>

      <section className="dz-reference-summary-grid">
        <Link href="/offers?view=mine"><small>العروض المكتملة</small><strong>{number(completedTasks)}</strong></Link>
        <Link href="/referrals"><small>الإحالات</small><strong>{referralCount === null ? "—" : number(referralCount)}</strong></Link>
        <Link href="/withdrawals"><small>طلبات السحب</small><strong>{withdrawalCount === null ? "—" : number(withdrawalCount)}</strong></Link>
      </section>

      <section className="dz-reference-referral">
        <div><h2>ادعُ أصدقاءك واربح المزيد</h2><p>شارك رابط الإحالة الخاص بك.</p></div>
        {referralLink ? <button type="button" onClick={copyReferral}>{copied ? "تم النسخ ✓" : "نسخ رابط الإحالة"}</button> : <Link href="/referrals">برنامج الإحالة ←</Link>}
      </section>

      <section className="dz-reference-activity">
        <div className="dz-reference-section-title"><h2>آخر النشاطات</h2><Link href="/wallet">عرض الكل ←</Link></div>
        {recentActivity.length ? recentActivity.map(item => <Link href={item.href} className="dz-reference-activity-row" key={item.key}><span>{item.status === "credit" ? "✓" : "◷"}</span><strong>{item.title}</strong><b>{item.detail}</b></Link>) : <p className="dz-reference-empty">لا يوجد نشاط حديث.</p>}
      </section>
      {isAdmin ? <Link className="dz-dash-admin-link" href="/admin/withdrawals">لوحة الإدارة</Link> : null}
    </main>
  );
}
