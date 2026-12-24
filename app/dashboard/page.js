
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUser(data.user);

      const { data: records, error: recordsError } = await supabase
        .from("wallet_transactions")
        .select("id, transaction_type, amount, description, created_at")
        .eq("user_id", data.user.id)
        .order("created_at", { ascending: false });

      if (!recordsError && records) {
        const total = records.reduce((sum, item) => {
          return sum + (
            item.transaction_type === "credit"
              ? Number(item.amount)
              : -Number(item.amount)
          );
        }, 0);

        setBalance(total);
        setTransactions(records);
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
        جارٍ تحميل لوحة المستخدم...
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: "35px" }}>

      <header className="site-header">
        <h2>DZ Rewards</h2>

        <button
          className="btn btn-outline"
          onClick={handleLogout}
        >
          تسجيل الخروج
        </button>
      </header>

      <section className="hero">
        <p>لوحة المستخدم</p>

        <h1>
          مرحباً {user?.user_metadata?.full_name || "بك"} 👋
        </h1>

        <p>تابع رصيدك ومكافآتك.</p>
      </section>

      <section
        className="card"
        style={{
          marginTop: "25px",
          textAlign: "center",
          borderColor: "var(--gold)",
          padding: "30px 20px"
        }}
      >
        <div style={{ fontSize: "38px" }}>🎁</div>

        <h2>العروض والمكافآت</h2>

        <p>
          اكتشف الألعاب والاستطلاعات والعروض
          المتاحة على منصة DZ Rewards.
        </p>

        <p style={{ color: "var(--muted)" }}>
          العروض والمكافآت غير مفعلة حالياً
          إلى حين ربط مصادر الإيرادات والتحقق منها.
        </p>

        <Link
          href="/offers"
          className="btn"
          style={{
            display: "inline-block",
            marginTop: "15px",
            textDecoration: "none"
          }}
        >
          اكتشف العروض الآن ←
        </Link>
      </section>

      <section className="cards" style={{ marginTop: "25px" }}>

        <div className="card">
          <h3>رصيد المحفظة</h3>

          <h1>
            {balance.toLocaleString("en-US")} نقطة
          </h1>

          <p>رصيدك من العمليات المسجلة.</p>
        </div>

        <div className="card">
          <h3>عدد العمليات</h3>

          <h1>{transactions.length}</h1>

          <p>إجمالي معاملات المحفظة.</p>
        </div>

      </section>

      <section className="card" style={{ marginTop: "25px" }}>
        <h2>سجل النقاط</h2>

        {transactions.length === 0 ? (
          <p>لا توجد معاملات حتى الآن.</p>
        ) : (
          transactions.map((item) => (
            <div
              key={item.id}
              style={{
                padding: "15px 0",
                borderBottom: "1px solid #244238"
              }}
            >
              <strong>{item.description}</strong>

              <p>
                {item.transaction_type === "credit" ? "+" : "-"}
                {item.amount} نقطة
              </p>

              <small>
                {new Date(item.created_at).toLocaleDateString("ar-DZ")}
              </small>
            </div>
          ))
        )}
      </section>

      <footer className="site-footer">
        DZ Rewards © 2026
      </footer>

    </main>
  );
}
