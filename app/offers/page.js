
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const categories = [
  { id: "all", name: "الكل", icon: "✨" },
  { id: "games", name: "الألعاب", icon: "🎮" },
  { id: "surveys", name: "الاستطلاعات", icon: "📊" },
  { id: "offers", name: "العروض", icon: "🎁" }
];

export default function OffersPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUser(data.user);
      setLoading(false);
    }

    checkUser();
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return <main className="container">جارٍ التحميل...</main>;
  }

  return (
    <main className="container" style={{ paddingTop: "30px" }}>
      <header className="site-header">
        <h2>DZ Rewards</h2>
        <button className="btn btn-outline" onClick={logout}>
          تسجيل الخروج
        </button>
      </header>

      <section className="hero">
        <p>منصة المكافآت الجزائرية</p>
        <h1>اكتشف العروض واربح المكافآت</h1>
        <p>
          مرحباً {user?.user_metadata?.full_name || "بك"}،
          استكشف الفرص المتاحة لك.
        </p>
      </section>

      <section className="cards">
        <div className="card">
          <h3>الألعاب</h3>
          <h1>🎮</h1>
          <p>ألعاب ومهام تفاعلية.</p>
        </div>

        <div className="card">
          <h3>الاستطلاعات</h3>
          <h1>📊</h1>
          <p>شارك برأيك في الاستطلاعات.</p>
        </div>

        <div className="card">
          <h3>العروض</h3>
          <h1>🎁</h1>
          <p>اكتشف عروض شركائنا.</p>
        </div>
      </section>

      <section style={{ marginTop: "35px" }}>
        <h2>استكشف المهام</h2>

        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          margin: "20px 0"
        }}>
          {categories.map((item) => (
            <button
              key={item.id}
              className={
                category === item.id ? "btn" : "btn btn-outline"
              }
              onClick={() => setCategory(item.id)}
            >
              {item.icon} {item.name}
            </button>
          ))}
        </div>

        <div className="card" style={{ textAlign: "center", padding: "35px 20px" }}>
          <h2>قريباً</h2>
          <p style={{ fontSize: "40px" }}>🚀</p>
          <h3>نعمل على تجهيز العروض الحقيقية</h3>
          <p>
            سنضيف الألعاب والاستطلاعات والعروض بعد التأكد من توفرها
            للمستخدمين في الجزائر.
          </p>
          <p>
            لا توجد مهام مدفوعة مفعلة حالياً.
          </p>
        </div>
      </section>

      <footer className="site-footer">
        DZ Rewards © 2026
      </footer>
    </main>
  );
}
