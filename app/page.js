"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { useLocale } from "../components/LocaleProvider";

const activities = [
  { icon: "🎮", title: "الألعاب", description: "اكتشف ألعاباً جديدة وأكمل التحديات المتاحة.", tag: "Gaming" },
  { icon: "📊", title: "الاستطلاعات", description: "شارك برأيك في استطلاعات الرأي المؤهلة.", tag: "Surveys" },
  { icon: "🎁", title: "العروض والمهام", description: "اكتشف العروض والمهام من شركائنا.", tag: "Offers" },
];

export default function Home() {
  const { t } = useLocale();
  const router = useRouter();
  const [sessionUser, setSessionUser] = useState(null);
  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setSessionUser(session?.user || null);
        if (session?.user) router.replace("/dashboard");
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSessionUser(data?.session?.user || null);
        if (data?.session?.user) router.replace("/dashboard");
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  useEffect(() => {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      console.warn("AdSense unit could not be initialized yet.", error);
    }
  }, []);

  return (
    <main>
      <section className="dz-home-hero">
        <div className="container">
          <div className="dz-promo-banner">
            <div className="dz-banner-glow dz-banner-glow-one" />
            <div className="dz-banner-glow dz-banner-glow-two" />
            <div className="dz-banner-copy">
              <img className="dz-banner-logo" src="/brand/dz-rewards-logo.svg" alt="شعار المنصة" />
              <strong className="dz-banner-wordmark">DZ Rewards</strong>
              <p>منصة المكافآت الجزائرية</p>
              <div className="dz-banner-actions">
                <span>🎮 الألعاب</span><span>☑ المهام</span><span>▶ العروض</span><span>♟ دعوة الأصدقاء</span>
              </div>
            </div>
            <div className="dz-banner-gift" aria-hidden="true">
              <div className="dz-gift-bow">✧</div><div className="dz-gift-box">★</div>
              <div className="dz-gift-coins">◉　◉　◉</div>
            </div>
            <div className="dz-banner-flag" aria-label="علم الجزائر"><i></i><b>☪</b><em>★</em></div>
            <div className="dz-banner-phone" aria-hidden="true">
              <img className="dz-phone-logo-image" src="/brand/dz-rewards-logo.svg" alt="شعار المنصة" />
              <span>✓ أكمل العروض</span><span>✓ نفذ المهام</span><span>✓ اجمع النقاط</span><span>✓ اطلب المكافآت</span>
            </div>
          </div>
          <div className="dz-banner-dots"><i></i><i className="active"></i><i></i></div>
          <div className="dz-home-intro">
            <h2>اربح المكافآت بكل <em>سهولة</em></h2>
            <p>أكمل العروض والمهام البسيطة، اجمع النقاط، ثم اسحب أرباحك عبر وسائل دفع محلية موثوقة في الجزائر.</p>
          </div>
          <div className="dz-home-features">
            <a href="/offers" className="dz-feature-card"><span className="dz-feature-icon">🎮</span><strong>اكتشف العروض</strong><small>ألعاب، تطبيقات، استطلاعات وأكثر</small></a>
            <a href="/offers" className="dz-feature-card"><span className="dz-feature-icon">☑</span><strong>نفذ المهام</strong><small>مهام سهلة وسريعة</small></a>
            <a href="/wallet" className="dz-feature-card"><span className="dz-feature-icon">🪙</span><strong>اجمع النقاط</strong><small>من العروض والمهام</small></a>
            <a href="/withdrawals" className="dz-feature-card"><span className="dz-feature-icon">▣</span><strong>اسحب أرباحك</strong><small>عبر BaridiMob أو Flexy</small></a>
          </div>
          <div className="dz-home-stats">
            <div><strong>10,000 نقطة</strong><span>الحد الأدنى للسحب</span></div>
            <div><strong>1,000 = 100 دج</strong><span>سعر التحويل</span></div>
            <div><strong>BaridiMob</strong><span>وسيلة سحب</span></div>
            <div><strong>Flexy</strong><span>وسيلة سحب</span></div>
          </div>
          <div className="dz-home-cta">
            <a href="/about" className="dz-cta-secondary">اعرف المزيد　ⓘ</a>
            <a href={sessionUser ? "/dashboard" : "/register"} className="dz-cta-primary">{sessionUser ? "العودة إلى حسابي" : "ابدأ الآن مجاناً"}　➜</a>
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <h2 className="section-title">{t("كيف تعمل المنصة؟")}</h2>
          <div className="cards">
            <article className="card"><h3>{t("01 — أنشئ حسابك")}</h3><p>{t("أنشئ حسابك للوصول إلى خدمات المنصة.")}</p></article>
            <article className="card"><h3>{t("02 — اختر نشاطاً")}</h3><p>{t("تصفح الأنشطة والعروض المتاحة لك.")}</p></article>
            <article className="card"><h3>{t("03 — اجمع النقاط")}</h3><p>{t("تُحتسب النقاط بعد التحقق من إتمام النشاط المؤهل.")}</p></article>
          </div>
        </div>
      </section>

      <section className="home-ad-section" aria-label="إعلان">
        <div className="container">
          <div className="home-ad-label">إعلان</div>
          <ins
            className="adsbygoogle home-adsense-unit"
            style={{ display: "block" }}
            data-ad-client="ca-pub-6248505352568833"
            data-ad-slot="3629860337"
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>
      </section>

      <section className="section" id="about">
        <div className="container">
          <div className="card home-about-card">
            <img className="home-about-logo" src="/brand/dz-rewards-logo.svg" alt="DZ Rewards" />
            <h2>{t("مرحباً بك في")}</h2>
            <p>{t("نحن نعمل على بناء منصة مكافآت رقمية تهدف إلى جمع الأنشطة والعروض في تجربة سهلة ومنظمة للمستخدمين.")}</p>
            <a href="/about" className="btn btn-outline">{t("تعرف علينا أكثر")}</a>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="logo home-footer-logo"><img className="home-footer-logo-image" src="/brand/dz-rewards-logo.svg" alt="DZ Rewards" /></div>
          <p>{t("منصة المكافآت الجزائرية")}</p>
          <nav className="home-footer-links">
            <a href="/about">{t("من نحن")}</a>
            <a href="/contact">{t("تواصل معنا")}</a>
            <a href="/privacy">{t("سياسة الخصوصية")}</a>
            <a href="/terms">{t("شروط الاستخدام")}</a>
          </nav>
          <p className="home-footer-copy">{t("© 2026 — جميع الحقوق محفوظة")}</p>
          <p className="home-footer-note">{t("المنصة في مرحلة التطوير. التسجيل والعروض والمكافآت والسحب غير مفعّلة حالياً.")}</p>
        </div>
      </footer>
    </main>
  );
}
