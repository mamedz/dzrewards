"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function WalletPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [balance, setBalance] = useState(0);
  const [testBalance, setTestBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadWallet() {
      if (isPreviewAuthDisabled) {
        const now = new Date();
        setUser({ user_metadata: { full_name: "زائر المعاينة" } });
        setTransactions([
          { id: "wallet-demo-1", transaction_type: "credit", amount: 500, description: "مهمة تجريبية مكتملة", created_at: now.toISOString() },
          { id: "wallet-demo-2", transaction_type: "credit", amount: 350, description: "مكافأة استطلاع تجريبي", created_at: new Date(now.getTime() - 86400000).toISOString() },
          { id: "wallet-demo-3", transaction_type: "credit", amount: 400, description: "مكافأة تسجيل تجريبية", created_at: new Date(now.getTime() - 2 * 86400000).toISOString() }
        ]);
        setBalance(1250);
        setTestBalance(0);
        setLoading(false);
        return;
      }

      const { data, error: authError } = await supabase.auth.getUser();

      if (authError || !data?.user) {
        router.replace("/login");
        return;
      }

      if (!active) return;
      setUser(data.user);

      const { data: rows, error: walletError } = await supabase
        .from("wallet_transactions")
        .select("id, transaction_type, amount, description, created_at")
        .eq("user_id", data.user.id)
        .order("created_at", { ascending: false });

      if (!active) return;

      if (walletError) {
        setError("تعذر تحميل سجل المحفظة. حاول تحديث الصفحة.");
      } else {
        const items = rows || [];
        const toScaled = (value) => Math.round((Number(value) || 0) * 10000);
        const testTotal = items.filter(item => String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
          const amount = toScaled(item.amount);
          if (item.transaction_type === "credit") return sum + amount;
          if (item.transaction_type === "debit") return sum - amount;
          return sum;
        }, 0) / 10000;
        const total = items.filter(item => !String(item.description || "").startsWith("TEST ONLY:")).reduce((sum, item) => {
          const amount = toScaled(item.amount);
          if (item.transaction_type === "credit") return sum + amount;
          if (item.transaction_type === "debit") return sum - amount;
          return sum;
        }, 0) / 10000;
        setTransactions(items);
        setBalance(total);
        setTestBalance(testTotal);
      }

      setLoading(false);
    }

    loadWallet();
    return () => { active = false; };
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return <main className={`container ${cls}`} style={{ paddingTop: 40 }}>{t("جارٍ تحميل المحفظة...")}</main>;
  }

  return (
    <main className="container" style={{ paddingTop: 25 }}>
      {isPreviewAuthDisabled ? <div className="card" role="status" style={{ marginTop: 12, border: "1px solid var(--gold)", textAlign: "center" }}><strong>وضع معاينة — بيانات تجريبية فقط</strong><p>الرصيد والمعاملات للعرض التصميمي فقط، ولا تمثل نقاطاً حقيقية أو قابلة للسحب. لا يتم الاتصال بقاعدة البيانات في هذه النسخة.</p></div> : null}
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        {isPreviewAuthDisabled ? <Link href="/dashboard" className="btn btn-outline">العودة للوحة التحكم</Link> : <button className="btn btn-outline" onClick={logout}>{t("تسجيل الخروج")}</button>}
      </header>

      <nav className="card" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 20, padding: 20 }}>
        <Link href="/dashboard">{t("لوحة التحكم")}</Link>
        <Link href="/wallet">{t("المحفظة")}</Link>
        <Link href="/offers">{t("العروض")}</Link>
        <Link href="/about">{t("من نحن")}</Link>
      </nav>

      <section className="hero">
        <p>{t("المحفظة الشخصية")}</p>
        <h1>مرحباً {user?.user_metadata?.full_name || "بك"}</h1>
        <p>{t("هنا يمكنك متابعة رصيدك وجميع حركات النقاط المسجلة.")}</p>
      </section>

      <section className="cards">
        <div className="card">
          <h3>{t("الرصيد القابل للسحب")}</h3>
          <h1>{balance.toLocaleString("en-US", { maximumFractionDigits: 4 })} نقطة</h1>
          <p>النقاط الحقيقية المتاحة للسحب.</p>
          {testBalance > 0 ? <p className="test-points-note">النقاط التجريبية غير القابلة للسحب: {testBalance.toLocaleString("en-US", { maximumFractionDigits: 4 })} نقطة.</p> : null}
        </div>
        <div className="card">
          <h3>{t("عدد المعاملات")}</h3>
          <h1>{transactions.length}</h1>
          <p>{t("إجمالي الحركات الظاهرة في السجل.")}</p>
        </div>
      </section>

      <section className="card" style={{ marginTop: 25 }}>
        <h2>{t("سجل المحفظة")}</h2>
        {error ? <p role="alert">{error}</p> : null}
        {!error && transactions.length === 0 ? <p>{t("لا توجد معاملات مسجلة في محفظتك حالياً.")}</p> : null}
        {transactions.map((item) => {
          const credit = item.transaction_type === "credit";
          const debit = item.transaction_type === "debit";
          return (
            <div key={item.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, padding: "15px 0", borderBottom: "1px solid #244238" }}>
              <div>
                <strong>{item.description || (credit ? "إضافة نقاط" : debit ? "خصم نقاط" : "معاملة")}</strong>
                <p style={{ margin: "6px 0 0" }}>{new Date(item.created_at).toLocaleString("ar-DZ")}</p>
              </div>
              <strong>{credit ? "+" : debit ? "-" : ""}{Number(item.amount || 0).toLocaleString("en-US", { maximumFractionDigits: 4 })} نقطة</strong>
              {String(item.description || "").startsWith("TEST ONLY:") ? <small className="test-transaction-label">نقاط تجريبية — غير قابلة للسحب</small> : null}
            </div>
          );
        })}
      </section>

      {isPreviewAuthDisabled ? <section className="card" style={{ marginTop: 25 }}><h2>السحب غير متاح في المعاينة</h2><p>لن يتم إنشاء أي طلب سحب أو إجراء مالي من بيانات العرض التجريبية.</p></section> : <section className="card" style={{ marginTop: 25 }}><h2>{t("السحب")}</h2><p>يمكنك تقديم طلب سحب يدوي بعد تفعيل إعداد قاعدة البيانات.</p><Link href="/withdrawals" className="btn" style={{ marginTop: 15 }}>{t("إدارة طلبات السحب")}</Link></section>}
    </main>
  );
}
