"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";
import AdPlacement from "../../components/AdPlacement";

const number = (value) => Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

export default function DashboardPage() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const [user, setUser] = useState(null);
  const [avatar, setAvatar] = useState("");
  const [balance, setBalance] = useState(0);
  const [referralCount, setReferralCount] = useState(null);
  const [withdrawnPoints, setWithdrawnPoints] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [offerTasks, setOfferTasks] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) { router.replace("/login"); return; }
      const current = data.user;
      if (active) setUser(current);

      const [{ data: adminStatus }, { data: records, error: recordsError }, { data: taskRecords }, { data: profile }, { count: referrals, error: referralsError }, { data: paidWithdrawals, error: withdrawalsError }] = await Promise.all([
        supabase.rpc("is_current_user_admin"),
        supabase.from("wallet_transactions").select("id,transaction_type,amount,description,created_at").eq("user_id", current.id).order("created_at", { ascending: false }),
        supabase.from("offer_completion_tracking").select("id,offer_name,status,points,started_at,confirmed_at").eq("user_id", current.id).order("updated_at", { ascending: false }).limit(30),
        supabase.from("profiles").select("avatar_url").eq("id", current.id).maybeSingle(),
        supabase.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_user_id", current.id),
        supabase.from("withdrawal_requests").select("amount_points").eq("user_id", current.id).eq("status", "paid")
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
      setWithdrawnPoints(withdrawalsError ? null : (paidWithdrawals || []).reduce((sum, item) => sum + (Number(item.amount_points) || 0), 0));
      setLoading(false);
    }
    loadDashboard();
    return () => { active = false; };
  }, [router]);

  const completedTasks = useMemo(() => offerTasks.filter(item => item.status === "completed").length, [offerTasks]);
  const recentActivity = useMemo(() => [
    ...transactions.slice(0, 4).map(item => ({
      key: "tx-" + item.id,
      title: item.description || t("عملية محفظة"),
      detail: (item.transaction_type === "credit" ? "+" : "−") + number(item.amount) + " " + t("نقطة"),
      status: item.transaction_type === "credit" ? "credit" : "debit",
      date: item.created_at
    })),
    ...offerTasks.slice(0, 3).map(item => ({
      key: "task-" + item.id,
      title: item.offer_name || t("مهمة"),
      detail: item.status === "completed" ? t("مكتمل") : item.status === "rejected" ? t("مرفوض") : t("قيد المراجعة"),
      status: item.status === "completed" ? "credit" : "pending",
      date: item.confirmed_at || item.started_at
    }))
  ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 3), [transactions, offerTasks, t]);

  if (loading) return <main className="container dashboard-page"><div className="dz-dashboard-loading">{t("جارٍ تحميل لوحة التحكم...")}</div></main>;

  const username = user?.user_metadata?.username || user?.user_metadata?.full_name || user?.email?.split("@")[0] || t("عضو DZ Rewards");
  const initials = String(username).trim().charAt(0).toUpperCase() || "S";

  return (
    <main className="container dashboard-page dz-reference-dashboard">
      <section className="dz-ref-profile">
        <div className="dz-ref-profile-copy">
          <h1>{username}</h1>
          <p>{isAdmin ? "👑 " + t("عضو ذهبي") : t("مرحباً بعودتك إلى DZ Rewards")}</p>
        </div>
        {avatar ? <img className="dz-ref-avatar" src={avatar} alt={t("الصورة الشخصية")} /> : <div className="dz-ref-avatar dz-ref-avatar-fallback">{initials}</div>}
      </section>

      <section className="dz-ref-stats" aria-label={t("إحصائيات الحساب")}>
        <article><span>{t("رصيد النقاط")}</span><strong>{number(balance)}</strong></article>
        <article><span>{t("إجمالي الإحالات")}</span><strong>{referralCount === null ? "—" : number(referralCount)}</strong></article>
        <article><span>{t("الأرباح المسحوبة")}</span><strong>{withdrawnPoints === null ? "—" : number(withdrawnPoints)}</strong></article>
        <article><span>{t("العروض المنجزة")}</span><strong>{completedTasks}</strong></article>
      </section>

      <section className="dz-ref-activity">
        <h2><span>♙</span>{t("نشاطك الأخير")}</h2>
        {recentActivity.length ? recentActivity.map(item => (
          <div className="dz-ref-activity-row" key={item.key}>
            <span className={"dz-ref-activity-state " + item.status}>{item.detail}</span>
            <strong>{item.title}</strong>
            <span className="dz-ref-activity-icon">{item.status === "credit" ? "▣" : item.status === "debit" ? "▤" : "◷"}</span>
          </div>
        )) : <p className="dz-ref-empty">{t("لا يوجد نشاط حديث حتى الآن. ابدأ باستكشاف العروض والمهام.")}</p>}
      </section>

      <section className="dz-ref-shortcuts" aria-label={t("اختصارات الحساب")}>
        <Link href="/dashboard"><span>▦</span>{t("لوحة التحكم")}</Link>
        <Link href="/profile"><span>♙</span>{t("الملف الشخصي")}</Link>
        <Link href="/profile"><span>⚙</span>{t("إعدادات الحساب")}</Link>
        <Link href="/notifications"><span>♧</span>{t("الإشعارات")}</Link>
        <Link href="/wallet"><span>▤</span>{t("سجل النقاط")}</Link>
        <Link href="/withdrawals"><span>▣</span>{t("سجل السحب")}</Link>
        {isAdmin ? <Link href="/admin/withdrawals"><span>⌘</span>{t("لوحة الإدارة")}</Link> : null}
      </section>

      <section className="dz-ref-quick-actions">
        <Link href="/offers">{t("اكتشف العروض")}</Link>
        <Link href="/tasks">{t("المهام")}</Link>
        <Link href="/referrals">{t("الإحالات")}</Link>
        <Link href="/withdrawals">{t("طلب سحب")}</Link>
      </section>

      <section className="card dz-ref-history" id="transactions">
        <h2>{t("سجل النقاط")}</h2>
        {transactions.length === 0 ? <p>{t("لا توجد معاملات حتى الآن.")}</p> : transactions.slice(0, 8).map(item => (
          <div className="dz-ref-history-row" key={item.id}>
            <strong>{item.description || t("عملية محفظة")}</strong>
            <b className={item.transaction_type === "credit" ? "credit" : "debit"}>{item.transaction_type === "credit" ? "+" : "−"}{number(item.amount)} {t("نقطة")}</b>
            <small>{new Date(item.created_at).toLocaleDateString(locale === "ar" ? "ar-DZ" : locale)}</small>
          </div>
        ))}
      </section>

      <section className="card dz-ref-history" id="offer-history">
        <h2>{t("حالة العروض")}</h2>
        {offerTasks.length === 0 ? <p>{t("لم تبدأ أي عرض بعد.")}</p> : offerTasks.slice(0, 8).map(task => (
          <div className="dz-ref-history-row" key={task.id}>
            <strong>{task.offer_name}</strong>
            <b>{task.status === "completed" ? t("مكتمل") : task.status === "rejected" ? t("مرفوض") : t("قيد المراجعة")}</b>
            <small>{task.points ? number(task.points) + " " + t("نقطة") : ""}</small>
          </div>
        ))}
      </section>
      <AdPlacement placementKey="dashboard_bottom" allowAdSense={false} />
    </main>
  );
}
