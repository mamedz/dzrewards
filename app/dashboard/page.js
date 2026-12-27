
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function DashboardPage() {
  const router = useRouter();
  const { t } = useLocale();

  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [testBalance, setTestBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      if (isPreviewAuthDisabled) {
        const now = new Date();
        setUser({ user_metadata: { full_name: "زائر المعاينة" } });
        setBalance(1250);
        setTestBalance(0);
        setIsAdmin(false);
        setTransactions([
          { id: "demo-1", transaction_type: "credit", amount: 500, description: "مهمة تجريبية مكتملة", created_at: now.toISOString() },
          { id: "demo-2", transaction_type: "credit", amount: 350, description: "مكافأة استطلاع تجريبي", created_at: new Date(now.getTime() - 86400000).toISOString() },
          { id: "demo-3", transaction_type: "credit", amount: 400, description: "مكافأة تسجيل تجريبية", created_at: new Date(now.getTime() - 2 * 86400000).toISOString() }
        ]);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUser(data.user);

      const { data: adminStatus, error: adminStatusError } = await supabase.rpc("is_current_user_admin");
      if (!adminStatusError) setIsAdmin(adminStatus === true);

      const referralCode = data.user.user_metadata?.referral_code;
      if (referralCode) {
        const { error: referralError } = await supabase.rpc("claim_referral_code", { input_code: referralCode });
        if (referralError) console.error("Referral attribution error:", referralError.message);
      }

      const { data: records, error: recordsError } = await supabase
        .from("wallet_transactions")
        .select("id, transaction_type, amount, description, created_at")
        .eq("user_id", data.user.id)
        .order("created_at", { ascending: false });

      if (recordsError) {
        console.error("Wallet error:", recordsError.message);
      } else {
        const list = records || [];

        const toScaled = (value) => Math.round((Number(value) || 0) * 10000);
        const testTotal = list.filter(item => String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => sum + (item.transaction_type === "credit" ? toScaled(item.amount) : -toScaled(item.amount)), 0) / 10000;
        const total = list.filter(item => !String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
          const amount = toScaled(item.amount);
          return sum + (item.transaction_type === "credit" ? amount : -amount);
        }, 0) / 10000;

        setBalance(total);
        setTestBalance(testTotal);
        setTransactions(list);
      }

      setLoading(false);
    }

    loadDashboard();
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="container">
        {t("جارٍ تحميل لوحة التحكم...")}
      </main>
    );
  }

  return (
    <main className="container dashboard-showcase" style={{ paddingTop: "25px" }}>

      {isPreviewAuthDisabled ? (
        <div className="card" role="status" style={{ marginTop: "12px", border: "1px solid var(--gold)", textAlign: "center" }}>
          <strong>وضع معاينة — بيانات تجريبية فقط</strong>
          <p style={{ marginBottom: 0 }}>الأرصدة والمعاملات المعروضة للتصميم فقط، وليست أموالاً أو نقاطاً حقيقية. لا يتم الاتصال بقاعدة بيانات المستخدمين في هذه النسخة.</p>
        </div>
      ) : null}

      <header className="site-header dashboard-showcase-head">
        <Link href="/" className="logo">
          DZ <span style={{ color: "var(--gold)" }}>REWARDS</span>
        </Link>

        {isPreviewAuthDisabled ? (
          <Link href="/login" className="btn btn-outline">إنهاء المعاينة</Link>
        ) : (
          <button className="btn btn-outline" onClick={handleLogout}>
            {t("تسجيل الخروج")}
          </button>
        )}
      </header>

      <nav
        className="card dashboard-showcase-nav"
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "18px",
          marginTop: "20px",
          padding: "20px"
        }}
      >
        <Link href="/">{t("الرئيسية")}</Link>
        <Link href="/wallet">{t("المحفظة")}</Link>
        <Link href="/profile">{t("ملفي الشخصي")}</Link>
        <Link href="/community">{t("غرفة المجتمع")}</Link>
        <Link href="/support">مراسلة الإدارة</Link>
        <Link href="/referrals">{t("الإحالات")}</Link>
        <Link href="/offers">{t("العروض")}</Link>
        {isAdmin ? <Link href="/admin/withdrawals" className="btn">{t("لوحة الإدارة")}</Link> : null}
        <Link href="/about">{t("من نحن")}</Link>
        <Link href="/contact">{t("اتصل بنا")}</Link>
        <Link href="/privacy">{t("الخصوصية")}</Link>
        <Link href="/terms">{t("الشروط")}</Link>
      </nav>

      <section className="hero dashboard-showcase-hero">
        <p>{t("لوحة المستخدم")}</p>

        <h1>
          {t("مرحباً")} {user?.user_metadata?.full_name || t("بك")} 👋
        </h1>

        <p>{t("تابع رصيدك واكتشف فرص المكافآت.")}</p>
      </section>

      <section className="cards dashboard-showcase-stats">
        <div className="card dashboard-showcase-card">
          <h3>{t("الرصيد القابل للسحب")}</h3>
          <h1>
            {balance.toLocaleString("en-US", { maximumFractionDigits: 4 })} {t("نقطة")}
          </h1>
          <p>{t("النقاط الحقيقية المتاحة للسحب بعد خصم الحجوزات.")}</p>
          {testBalance > 0 ? <p className="test-points-note">{t("لديك أيضاً")} {testBalance.toLocaleString("en-US", { maximumFractionDigits: 4 })} {t("نقطة")} تجريبية غير قابلة للسحب.</p> : null}
        </div>

        <div className="card">
          <h3>{t("عدد العمليات")}</h3>
          <h1>{transactions.length}</h1>
          <p>{t("إجمالي معاملات المحفظة.")}</p>
        </div>
      </section>

      <section className="cards dashboard-showcase-links" style={{ marginTop: "25px" }}>
        <div className="card">
          <h2>🎁 {t("العروض والمكافآت")}</h2>
          <p>
            {t("اكتشف الألعاب والاستطلاعات والمهام المتاحة.")}
          </p>

          <Link href="/offers" className="btn">
            {t("استكشاف العروض")}
          </Link>
        </div>

        <div className="card">
          <h2>💰 {t("محفظتي")}</h2>
          <p>{t("تابع رصيدك وسجل معاملاتك.")}</p>
          <Link href="/wallet" className="btn btn-outline">{t("فتح المحفظة")}</Link>
        </div>

        <div className="card">
          <h2>🛡️ الدعم الرسمي</h2>
          <p>تواصل بشكل خاص مع إدارة DZ Rewards وتابع الردود من داخل حسابك.</p>
          <Link href="/support" className="btn btn-outline">مراسلة الإدارة</Link>
        </div>

        <div className="card">
          <h2>💬 {t("غرفة المجتمع")}</h2>
          <p>{t("تواصل مع أعضاء DZ Rewards في دردشة عامة.")}</p>
          <Link href="/community" className="btn btn-outline">{t("دخول الدردشة")}</Link>
        </div>

        <div className="card">
          <h2>👤 {t("ملفي الشخصي")}</h2>
          <p>{t("حدّث اسمك وبيانات التواصل.")}</p>
          <Link href="/profile" className="btn btn-outline">{t("إدارة الحساب")}</Link>
        </div>
        {isAdmin ? (
          <div className="card">
            <h2>🛡️ إدارة المنصة</h2>
            <p>مراجعة طلبات السحب وإدارة العمليات الإدارية.</p>
            <Link href="/admin/withdrawals" className="btn">فتح {t("لوحة الإدارة")}</Link>
          </div>
        ) : null}
      </section>

      <section
        className="card dashboard-showcase-transactions"
        id="transactions"
        style={{ marginTop: "25px" }}
      >
        <h2>{t("سجل النقاط")}</h2>

        {transactions.length === 0 ? (
          <p>{t("لا توجد معاملات حتى الآن.")}</p>
        ) : (
          transactions.map((item) => (
            <div
              key={item.id}
              style={{
                padding: "15px 0",
                borderBottom: "1px solid #244238"
              }}
            >
              <strong>
                {item.description || t("عملية محفظة")}
              </strong>

              <p>
                {item.transaction_type === "credit" ? "+" : "-"}
                {Number(item.amount).toLocaleString("en-US", { maximumFractionDigits: 4 })} {t("نقطة")}
              </p>

              <small>
                {new Date(item.created_at).toLocaleDateString("ar-DZ")}
              </small>
            </div>
          ))
        )}
      </section>

      <footer className="site-footer">
        <div className="logo" style={{ justifyContent: "center" }}>
          DZ REWARDS
        </div>

        <p>{t("منصة المكافآت الجزائرية")}</p>

        <div style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "15px",
          marginTop: "15px"
        }}>
          <Link href="/about">{t("من نحن")}</Link>
          <Link href="/contact">{t("اتصل بنا")}</Link>
          <Link href="/privacy">{t("سياسة الخصوصية")}</Link>
          <Link href="/terms">{t("شروط الاستخدام")}</Link>
        </div>

        <p style={{ marginTop: "20px" }}>
          DZ Rewards © 2026
        </p>
      </footer>

    </main>
  );
}
