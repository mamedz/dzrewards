"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function OffersPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [wallUrl, setWallUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [wallError, setWallError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadWall() {
      const { data, error } = await supabase.auth.getSession();
      const session = data?.session;

      if (error || !session?.user || !session?.access_token) {
        router.replace("/login");
        return;
      }

      if (!active) return;
      setUser(session.user);

      try {
        const response = await fetch("/api/offerwall-link", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`
          },
          cache: "no-store"
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "تعذر تجهيز جدار العروض حالياً.");
        }

        if (active) setWallUrl(result.wallUrl);
      } catch (error) {
        if (active) setWallError(error.message || "حدث خطأ أثناء تحميل العروض.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadWall();
    return () => { active = false; };
  }, [router]);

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
        <p style={{ color: "var(--gold)" }}>🎁 مركز الأنشطة والمكافآت</p>
        <h1>اكتشف الأنشطة.<span> أنجز واجمع النقاط.</span></h1>
        <p>
          مرحباً {user?.user_metadata?.full_name || "بك"}،
          اختر العروض المتاحة وأكمل شروطها. تُضاف المكافآت بعد تأكيد الإنجاز من الشريك.
        </p>
      </section>

      <section className="section">
        <div className="card" style={{ borderColor: "var(--gold)", padding: "18px" }}>
          <h2 className="section-title">عروض Offerwall.GG</h2>
          <p>العروض التي تظهر هنا مقدمة من الشريك، وقد تختلف حسب البلد والجهاز وشروط كل عرض.</p>

          {loading && <p role="status">جارٍ تجهيز جدار العروض الآمن...</p>}

          {!loading && wallError && (
            <div role="alert" style={{ marginTop: "16px" }}>
              <p>{wallError}</p>
              <p>إذا استمرت المشكلة، تواصل مع دعم DZ Rewards.</p>
            </div>
          )}

          {!loading && wallUrl && (
            <iframe
              title="DZ Rewards Offerwall"
              src={wallUrl}
              style={{
                width: "100%",
                height: "850px",
                border: "0",
                borderRadius: "12px",
                background: "#fff",
                marginTop: "18px"
              }}
              allow="clipboard-write"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>
      </section>

      <section className="section">
        <div className="card">
          <h2>قبل إكمال أي عرض</h2>
          <ul>
            <li>اقرأ شروط العرض كاملة قبل البدء.</li>
            <li>استخدم حسابك الشخصي نفسه على الجهاز المطلوب.</li>
            <li>لا تستخدم VPN أو أكثر من حساب للتحايل على شروط الشريك.</li>
            <li>قد يستغرق تأكيد المكافأة بعض الوقت بعد إكمال العرض.</li>
            <li>لا تُضاف النقاط إلا بعد وصول تأكيد موثّق إلى DZ Rewards.</li>
          </ul>
          <Link href="/dashboard" className="btn" style={{ marginTop: "18px" }}>
            العودة إلى لوحة المستخدم
          </Link>
        </div>
      </section>

      <footer className="site-footer">
        <h2>DZ REWARDS</h2>
        <p>{t("منصة المكافآت الرقمية الجزائرية")}</p>
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "15px", marginTop: "15px" }}>
          <Link href="/about">{t("من نحن")}</Link>
          <Link href="/contact">{t("اتصل بنا")}</Link>
          <Link href="/privacy">{t("سياسة الخصوصية")}</Link>
          <Link href="/terms">{t("شروط الاستخدام")}</Link>
        </div>
        <p style={{ marginTop: "20px" }}>DZ Rewards © 2026 — جميع الحقوق محفوظة</p>
      </footer>
    </main>
  );
}
