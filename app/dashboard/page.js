
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUser(data.user);
      setLoading(false);
    }

    loadUser();
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="container" style={{ paddingTop: "60px" }}>
        <p>جارٍ تحميل لوحة التحكم...</p>
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: "35px" }}>
      <header className="site-header">
        <h2>DZ Rewards</h2>
        <button className="btn btn-outline" onClick={handleLogout}>
          تسجيل الخروج
        </button>
      </header>

      <section className="hero">
        <p>لوحة المستخدم</p>
        <h1>
          مرحباً {user.user_metadata?.full_name || "بك"} 👋
        </h1>
        <p>تابع حسابك واستكشف فرص المكافآت.</p>
      </section>

      <section className="cards">
        <div className="card">
          <h3>رصيدك</h3>
          <h1>0 نقطة</h1>
          <p>لا توجد مكافآت معتمدة حالياً.</p>
        </div>

        <div className="card">
          <h3>العروض المكتملة</h3>
          <h1>0</h1>
          <p>سيظهر نشاطك هنا.</p>
        </div>

        <div className="card">
          <h3>طلبات السحب</h3>
          <h1>0</h1>
          <p>لا توجد طلبات سحب.</p>
        </div>
      </section>

      <section className="card" style={{ marginTop: "25px" }}>
        <h2>ابدأ رحلتك</h2>
        <p>
          ستظهر الألعاب والاستطلاعات والعروض هنا بعد ربط مصادر المكافآت.
        </p>
        <p>المنصة قيد التطوير، ولم يتم تفعيل المكافآت بعد.</p>
      </section>

      <footer className="site-footer">
        DZ Rewards © 2026
      </footer>
    </main>
  );
}
