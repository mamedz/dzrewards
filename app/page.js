"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useLocale } from "../components/LocaleProvider";
import OfferwallBanner from "../components/OfferwallBanner";

const activities = [
  { icon: "🎮", title: "الألعاب", description: "اكتشف ألعاباً جديدة وأكمل التحديات المتاحة.", tag: "Gaming" },
  { icon: "📊", title: "الاستطلاعات", description: "شارك برأيك في استطلاعات الرأي المؤهلة.", tag: "Surveys" },
  { icon: "🎁", title: "العروض والمهام", description: "اكتشف العروض والمهام من شركائنا.", tag: "Offers" },
];

export default function Home() {
  const { t } = useLocale();
  const [sessionUser, setSessionUser] = useState(null);
  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSessionUser(session?.user || null);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSessionUser(data?.session?.user || null);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      console.warn("AdSense unit could not be initialized yet.", error);
    }
  }, []);

  return (
    <main>
      <section className="hero">
        <div className="container">
          <div className="home-kicker">✦ {t("منصة المكافآت الرقمية")}</div>
          <h1>{t("اكتشف. أنجز.")}<span> {t("واكسب المكافآت.")}</span></h1>
          <p>{t("مرحباً بك في DZ Rewards، منصتك لاكتشاف الألعاب والاستطلاعات والعروض الرقمية في مكان واحد.")}</p>
          <div className="home-hero-actions">
            <a href={sessionUser ? "/dashboard" : "/register"} className="btn">
              {sessionUser ? t("العودة إلى حسابي ←") : t("ابدأ الآن ←")}
            </a>
            <a href="#how" className="btn btn-outline">{t("اكتشف كيف تعمل المنصة")}</a>
          </div>
          <div className="home-feature-list">
            <span>🎮 {t("ألعاب")}</span>
            <span>📊 {t("استطلاعات")}</span>
            <span>🎁 {t("عروض")}</span>
            <span>💎 {t("مكافآت")}</span>
          </div>
        </div>
      </section>

      <section className="offerwall-ad-band offerwall-home-leaderboard" aria-label="إعلان"><div className="container"><OfferwallBanner size="728x90" /></div></section>

      <section className="section" id="activities">
        <div className="container">
          <h2 className="section-title">{t("اكتشف طرق المشاركة")}</h2>
          <p className="home-section-intro">{t("اختر النشاط الذي يناسبك واكتشف الفرص المتاحة.")}</p>
          <div className="cards">
            {activities.map((item) => (
              <article className="card" key={item.tag}>
                <div className="home-activity-icon">{item.icon}</div>
                <span className="home-activity-tag">{item.tag}</span>
                <h3>{t(item.title)}</h3>
                <p>{t(item.description)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="offerwall-ad-band offerwall-home-halfpage" aria-label="إعلان"><div className="container"><OfferwallBanner size="300x600" /></div></section>

      <section className="section" id="how">
        <div className="container">
          <h2 className="section-title">{t("كيف تعمل DZ Rewards؟")}</h2>
          <div className="cards">
            <article className="card"><h3>{t("01 — أنشئ حسابك")}</h3><p>{t("أنشئ حسابك للوصول إلى خدمات المنصة.")}</p></article>
            <article className="card"><h3>{t("02 — اختر نشاطاً")}</h3><p>{t("تصفح الأنشطة والعروض المتاحة لك.")}</p></article>
            <article className="card"><h3>{t("03 — اجمع النقاط")}</h3><p>{t("تُحتسب النقاط بعد التحقق من إتمام النشاط المؤهل.")}</p></article>
          </div>
        </div>
      </section>

      <section className="offerwall-ad-band" aria-label="إعلان"><div className="container"><OfferwallBanner size="adaptive" /></div></section>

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
            <div className="logo-mark home-about-mark">DZ</div>
            <h2>{t("مرحباً بك في")} <span>DZ Rewards</span></h2>
            <p>{t("نحن نعمل على بناء منصة مكافآت رقمية تهدف إلى جمع الأنشطة والعروض في تجربة سهلة ومنظمة للمستخدمين.")}</p>
            <a href="/about" className="btn btn-outline">{t("تعرف علينا أكثر")}</a>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="logo home-footer-logo"><span className="logo-mark">DZ</span>DZ REWARDS</div>
          <p>{t("منصة المكافآت الجزائرية")}</p>
          <nav className="home-footer-links">
            <a href="/about">{t("من نحن")}</a>
            <a href="/contact">{t("تواصل معنا")}</a>
            <a href="/privacy">{t("سياسة الخصوصية")}</a>
            <a href="/terms">{t("شروط الاستخدام")}</a>
          </nav>
          <p className="home-footer-copy">{t("© 2026 DZ Rewards — جميع الحقوق محفوظة")}</p>
          <p className="home-footer-note">{t("المنصة في مرحلة التطوير. التسجيل والعروض والمكافآت والسحب غير مفعّلة حالياً.")}</p>
        </div>
      </footer>
    </main>
  );
}
