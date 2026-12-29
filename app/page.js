"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { useLocale } from "../components/LocaleProvider";
import { BrandLogo } from "../components/BrandProvider";

const activities = [
  { icon: "🎮", title: "الألعاب", description: "اكتشف ألعاباً جديدة وأكمل التحديات المتاحة.", tag: "Gaming" },
  { icon: "📊", title: "الاستطلاعات", description: "شارك برأيك في استطلاعات الرأي المؤهلة.", tag: "Surveys" },
  { icon: "🎁", title: "العروض والمهام", description: "اكتشف العروض والمهام من شركائنا.", tag: "Offers" },
];

export default function Home() {
  const { t } = useLocale();
  const router = useRouter();
  const [sessionUser, setSessionUser] = useState(null);
  const [banners, setBanners] = useState([]);
  const [activeBanner, setActiveBanner] = useState(0);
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
    let active = true;
    supabase.rpc("get_active_dz_banners").then(({ data, error }) => {
      if (active && !error) setBanners(data || []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => setActiveBanner((current) => (current + 1) % banners.length), 5000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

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
          <div className="dz-promo-banner dz-promo-banner-image">
            {banners.length > 0 ? (
              <a href={banners[activeBanner]?.link_url || "#"} onClick={(event) => { if (!banners[activeBanner]?.link_url) event.preventDefault(); }} target={banners[activeBanner]?.link_url ? "_blank" : undefined} rel="noopener noreferrer" aria-label={banners[activeBanner]?.title || "DZ Rewards"}>
                <img className="dz-home-banner-reference" src={banners[activeBanner]?.image_url} alt={banners[activeBanner]?.alt_text || "DZ Rewards"} />
              </a>
            ) : (
              <img className="dz-home-banner-reference" src="/brand/dz-rewards-home-banner.svg" alt="DZ Rewards — منصة المكافآت الجزائرية" />
            )}
          </div>
          {banners.length > 1 ? <div className="dz-banner-dots" aria-label="اختيار البنر">{banners.map((banner, index) => <button key={banner.id} type="button" className={index === activeBanner ? "active" : ""} aria-label={"البنر " + (index + 1)} onClick={() => setActiveBanner(index)} />)}</div> : null}
          <div className="dz-home-intro">
            <h2>اربح المكافآت بكل <em>سهولة</em></h2>
            <p>أكمل العروض والمهام البسيطة، اجمع النقاط، ثم اسحب أرباحك عبر وسائل دفع محلية موثوقة في الجزائر.</p>
          </div>
          <div className="dz-home-features">
            <a href="/offers" className="dz-feature-card"><span className="dz-feature-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M9 11h14a5 5 0 0 1 4.8 6.4l-1.3 4.2a3 3 0 0 1-4.8 1.4L18 20h-4l-3.7 3a3 3 0 0 1-4.8-1.4l-1.3-4.2A5 5 0 0 1 9 11Z"/><path d="M10 14v6m-3-3h6m9-1h.1m3 3h.1"/></svg></span><strong>اكتشف العروض</strong><small>ألعاب، تطبيقات، استطلاعات وأكثر</small></a>
            <a href="/offers" className="dz-feature-card"><span className="dz-feature-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="7" y="5" width="18" height="23" rx="2"/><path d="M12 5V3h8v2m-8 9 3 3 6-7m-9 12h10"/></svg></span><strong>نفذ المهام</strong><small>مهام سهلة وسريعة</small></a>
            <a href="/wallet" className="dz-feature-card"><span className="dz-feature-icon gold" aria-hidden="true"><svg viewBox="0 0 32 32"><ellipse cx="11" cy="9" rx="7" ry="3"/><path d="M4 9v5c0 1.7 3.1 3 7 3 1 0 2-.1 2.9-.3M4 14v5c0 1.7 3.1 3 7 3 1.2 0 2.3-.2 3.2-.4M18 14c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3Zm0 0v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5m-14 5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/></svg></span><strong>اجمع النقاط</strong><small>من العروض والمهام</small></a>
            <a href="/withdrawals" className="dz-feature-card"><span className="dz-feature-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="4" y="8" width="24" height="19" rx="3"/><path d="M4 13h24M10 8V5h12v3m-9 10h6"/></svg></span><strong>اسحب أرباحك</strong><small>عبر BaridiMob أو Flexy</small></a>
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
            <BrandLogo compact className="home-about-logo" alt="DZ Rewards" />
            <h2>{t("مرحباً بك في")}</h2>
            <p>{t("نحن نعمل على بناء منصة مكافآت رقمية تهدف إلى جمع الأنشطة والعروض في تجربة سهلة ومنظمة للمستخدمين.")}</p>
            <a href="/about" className="btn btn-outline">{t("تعرف علينا أكثر")}</a>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="logo home-footer-logo"><BrandLogo compact className="home-footer-logo-image" alt="DZ Rewards" /></div>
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
