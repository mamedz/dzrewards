
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

const categories = [
  {
    icon: "🎮",
    title: "الألعاب",
    description: "اكتشف ألعاباً رقمية واختبر تجارب جديدة عند توفرها."
  },
  {
    icon: "📊",
    title: "الاستطلاعات",
    description: "شارك في استطلاعات الرأي التي تناسب المستخدمين في الجزائر."
  },
  {
    icon: "🎁",
    title: "العروض الرقمية",
    description: "استكشف عروض الشركاء والمهام الرقمية بعد تفعيلها."
  }
];

const steps = [
  {
    number: "01",
    title: "إنشاء حساب",
    description: "أنشئ حسابك للوصول إلى خدمات DZ Rewards."
  },
  {
    number: "02",
    title: "اختيار نشاط",
    description: "تصفح الأنشطة المتاحة واقرأ شروط كل عرض."
  },
  {
    number: "03",
    title: "إكمال النشاط",
    description: "اتبع تعليمات العرض وأكمل المتطلبات المطلوبة."
  },
  {
    number: "04",
    title: "التحقق من الإنجاز",
    description: "تتم مراجعة الإنجاز قبل تسجيل أي نقاط مستحقة."
  }
];

export default function OffersPage() {
  const { t } = useLocale();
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
        جارٍ تحميل الصفحة...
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
          🎁 مركز الأنشطة والمكافآت
        </p>

        <h1>
          اكتشف الأنشطة.
          <span> أنجز واجمع النقاط.</span>
        </h1>

        <p>
          مرحباً {user?.user_metadata?.full_name || "بك"}،
          أهلاً بك في مركز الأنشطة الخاص بمنصة DZ Rewards.
          نعمل على توفير فرص رقمية مناسبة للمستخدمين في الجزائر.
        </p>
      </section>

      <section className="section">
        <h2 className="section-title">
          أنواع الأنشطة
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

              <p style={{
                color: "var(--gold)",
                fontWeight: "bold",
                marginTop: "18px"
              }}>
                قيد الإعداد
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">
          كيف تعمل DZ Rewards؟
        </h2>

        <div className="cards">
          {steps.map((step) => (
            <article className="card" key={step.number}>
              <p style={{
                color: "var(--gold)",
                fontWeight: "bold",
                fontSize: "22px"
              }}>
                {step.number}
              </p>

              <h2>{step.title}</h2>
              <p>{step.description}</p>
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
          <div style={{ fontSize: "42px" }}>🚀</div>

          <h2 style={{ marginTop: "15px" }}>
            إطلاق الخدمات قيد التحضير
          </h2>

          <p style={{
            maxWidth: "650px",
            margin: "15px auto"
          }}>
            نعمل على استكمال التكامل التقني مع شركاء الأنشطة
            واختبار توفر العروض وشروطها للمستخدمين في الجزائر.
            سيتم نشر الأنشطة بعد التأكد من جاهزيتها.
          </p>

          <p style={{
            color: "var(--gold)",
            fontWeight: "bold"
          }}>
            لا توجد أنشطة مدفوعة أو مكافآت متاحة حالياً.
          </p>

          <p>
            لن تتم إضافة نقاط إلى حسابك إلا بعد التحقق
            من إنجاز نشاط مؤهل وتأكيده.
          </p>

          <Link
            href="/dashboard"
            className="btn"
            style={{ marginTop: "20px" }}
          >
            العودة إلى لوحة المستخدم
          </Link>
        </div>
      </section>

      <footer className="site-footer">
        <h2>DZ REWARDS</h2>
        <p>{t("منصة المكافآت الرقمية الجزائرية")}</p>

        <div style={{
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: "15px",
          marginTop: "15px"
        }}>
          <Link href="/about">{t("من نحن")}</Link>
          <Link href="/contact">{t("اتصل بنا")}</Link>
          <Link href="/privacy">{t("سياسة الخصوصية")}</Link>
          <Link href="/terms">{t("شروط الاستخدام")}</Link>
        </div>

        <p style={{ marginTop: "20px" }}>
          DZ Rewards © 2026 — جميع الحقوق محفوظة
        </p>
      </footer>

    </main>
  );
}
