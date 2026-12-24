
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

const categories = [
  {
    icon: "🎮",
    title: "الألعاب",
    description: "اكتشف ألعاباً جديدة وتحديات رقمية.",
    status: "قريباً",
  },
  {
    icon: "📊",
    title: "الاستطلاعات",
    description: "شارك برأيك في استطلاعات الرأي المتاحة.",
    status: "قريباً",
  },
  {
    icon: "🎁",
    title: "العروض والمهام",
    description: "اكتشف عروض شركائنا والمهام الرقمية.",
    status: "قريباً",
  },
];

export default function OffersPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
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

  if (loading) {
    return (
      <main className="container">
        جارٍ تحميل صفحة العروض...
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: "25px" }}>

      <header className="site-header">
        <Link href="/" className="logo">
          DZ <span style={{ color: "var(--gold)" }}>REWARDS</span>
        </Link>

        <Link href="/dashboard" className="btn btn-outline">
          لوحة المستخدم
        </Link>
      </header>

      <section className="hero">
        <p style={{ color: "var(--gold)" }}>
          🎁 مركز المكافآت
        </p>

        <h1>
          اكتشف العروض
          <span> واجمع النقاط.</span>
        </h1>

        <p>
          مرحباً {user?.user_metadata?.full_name || "بك"}،
          استكشف أنواع الأنشطة التي ستتوفر على DZ Rewards.
        </p>
      </section>

      <section className="section">
        <h2 className="section-title">
          اختر نوع النشاط
        </h2>

        <div className="cards">
          {categories.map((item) => (
            <article className="card" key={item.title}>
              <div style={{
                fontSize: "42px",
                marginBottom: "15px"
              }}>
                {item.icon}
              </div>

              <h2>{item.title}</h2>

              <p>{item.description}</p>

              <div style={{
                marginTop: "20px",
                color: "var(--gold)",
                fontWeight: "bold"
              }}>
                {item.status}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="card" style={{
          textAlign: "center",
          padding: "35px 20px",
          borderColor: "var(--gold)"
        }}>
          <div style={{ fontSize: "40px" }}>🚀</div>

          <h2 style={{ marginTop: "15px" }}>
            نعمل على تجهيز العروض
          </h2>

          <p style={{ maxWidth: "600px", margin: "15px auto" }}>
            نعمل على ربط المنصة بشركاء العروض والتحقق
            من توفر الأنشطة للمستخدمين في الجزائر.
            ستظهر العروض هنا بعد اكتمال الربط والاختبارات.
          </p>

          <p style={{
            color: "var(--gold)",
            fontWeight: "bold"
          }}>
            لا توجد عروض أو مكافآت مفعّلة حالياً.
          </p>

          <Link
            href="/dashboard"
            className="btn btn-outline"
            style={{ marginTop: "20px" }}
          >
            العودة إلى لوحة المستخدم
          </Link>
        </div>
      </section>

      <footer className="site-footer">
        <p>DZ REWARDS</p>
        <p>منصة المكافآت الجزائرية</p>

        <div style={{
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: "15px",
          marginTop: "15px"
        }}>
          <Link href="/about">من نحن</Link>
          <Link href="/contact">اتصل بنا</Link>
          <Link href="/privacy">الخصوصية</Link>
          <Link href="/terms">الشروط</Link>
        </div>

        <p style={{ marginTop: "20px" }}>
          DZ Rewards © 2026
        </p>
      </footer>

    </main>
  );
}
