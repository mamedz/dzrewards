"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { BrandLogo } from "../components/BrandProvider";
import AdPlacement from "../components/AdPlacement";

const benefits = [
  { icon: "▱", title: "عروض متنوعة", detail: "اختر من الفرص المتاحة" },
  { icon: "◇", title: "مكافآت حقيقية", detail: "اجمع النقاط عند الإنجاز" },
  { icon: "ϟ", title: "سحب سهل", detail: "تابع رصيدك وطلباتك" },
  { icon: "♢", title: "منصة موثوقة", detail: "حسابك ونقاطك في مكان واحد" },
];

const steps = [
  { number: "1", icon: "♙", title: "أنشئ حساباً", detail: "سجّل مجاناً في خطوات بسيطة." },
  { number: "2", icon: "☷", title: "أكمل العروض", detail: "نفّذ العروض والمهام المتاحة." },
  { number: "3", icon: "▣", title: "اسحب أرباحك", detail: "حوّل نقاطك إلى مكافآت." },
];

export default function Home() {
  const router = useRouter();
  const [sessionUser, setSessionUser] = useState(null);
  const [banners, setBanners] = useState([]);
  const [activeBanner, setActiveBanner] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const user = data?.session?.user || null;
      setSessionUser(user);
      if (user) router.replace("/dashboard");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user || null;
      setSessionUser(user);
      if (user) router.replace("/dashboard");
    });
    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    let active = true;
    supabase.rpc("get_active_dz_banners").then(({ data, error }) => {
      if (active && !error) setBanners(Array.isArray(data) ? data : []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(
      () => setActiveBanner((current) => (current + 1) % banners.length),
      6000
    );
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const banner = banners[activeBanner];

  return (
    <main className="dz-home-v2">
      <section className="dz-home-v2-hero">
        <div className="dz-home-v2-hero-inner">
          <div className="dz-home-v2-hero-art" aria-hidden="true">
            <img src="/brand/dz-rewards-home-banner.svg" alt="" />
          </div>
          <div className="dz-home-v2-hero-copy">
            <span className="dz-home-v2-eyebrow">منصة المكافآت الجزائرية</span>
            <h1>أنجز العروض والمهام<br /><em>واربح مكافآت حقيقية</em></h1>
            <p>منصة جزائرية موثوقة لربح النقاط من العروض والمهام المتاحة، مع متابعة رصيدك وطلبات السحب بسهولة.</p>
            <div className="dz-home-v2-actions">
              <a className="dz-home-v2-button dz-home-v2-button-primary" href={sessionUser ? "/dashboard" : "/register"}>
                {sessionUser ? "الذهاب إلى حسابي" : "ابدأ الآن مجاناً"} <span aria-hidden="true">↗</span>
              </a>
              <a className="dz-home-v2-button dz-home-v2-button-outline" href="/login">تسجيل الدخول</a>
            </div>
          </div>
        </div>
      </section>

      {banners.length > 0 ? (
        <section className="dz-home-v2-promo container" aria-label="إعلانات المنصة">
          <a
            href={banner?.link_url || "#"}
            onClick={(event) => { if (!banner?.link_url) event.preventDefault(); }}
            target={banner?.link_url ? "_blank" : undefined}
            rel="noopener noreferrer"
            aria-label={banner?.title || "إعلان من DZ Rewards"}
          >
            {banner?.image_url ? <img src={banner.image_url} alt={banner.alt_text || banner.title || "إعلان DZ Rewards"} /> : null}
          </a>
          {banners.length > 1 ? (
            <div className="dz-home-v2-dots" aria-label="اختيار الإعلان">
              {banners.map((item, index) => (
                <button key={item.id || index} type="button" className={index === activeBanner ? "active" : ""} aria-label={"الإعلان " + (index + 1)} onClick={() => setActiveBanner(index)} />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="dz-home-v2-benefits container" aria-label="مميزات المنصة">
        {benefits.map((item) => (
          <article className="dz-home-v2-benefit" key={item.title}>
            <span className="dz-home-v2-benefit-icon" aria-hidden="true">{item.icon}</span>
            <div><strong>{item.title}</strong><small>{item.detail}</small></div>
          </article>
        ))}
      </section>

      <section className="dz-home-v2-section container">
        <div className="dz-home-v2-section-title">
          <span />
          <h2>كيف تعمل المنصة؟</h2>
          <span />
        </div>
        <div className="dz-home-v2-steps">
          {steps.map((step) => (
            <article className="dz-home-v2-step" key={step.number}>
              <b className="dz-home-v2-step-number">{step.number}</b>
              <span className="dz-home-v2-step-icon" aria-hidden="true">{step.icon}</span>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="dz-home-v2-section dz-home-v2-payout-section container">
        <div className="dz-home-v2-section-title">
          <span />
          <h2>طرق السحب المتاحة</h2>
          <span />
        </div>
        <div className="dz-home-v2-payouts">
          <a href="/withdrawals" className="dz-home-v2-payout dz-home-v2-baridi">
            <span className="dz-home-v2-payout-mark" aria-hidden="true">ب</span>
            <strong>بريدي موب</strong>
          </a>
          <a href="/withdrawals" className="dz-home-v2-payout dz-home-v2-flexy">
            <span className="dz-home-v2-payout-mark" aria-hidden="true">F</span>
            <strong>فليكسي</strong>
          </a>
        </div>
      </section>

      <section className="dz-home-v2-section container">
        <div className="dz-home-v2-section-title">
          <span />
          <h2>لماذا DZ Rewards؟</h2>
          <span />
        </div>
        <div className="dz-home-v2-reasons">
          <div><span aria-hidden="true">✓</span><strong>واجهة سهلة وواضحة</strong></div>
          <div><span aria-hidden="true">✓</span><strong>تعمل على الهاتف والحاسوب</strong></div>
          <div><span aria-hidden="true">✓</span><strong>متابعة رصيدك وعملياتك</strong></div>
          <div><span aria-hidden="true">✓</span><strong>دعم ومساعدة للمستخدمين</strong></div>
        </div>
      </section>

      <div className="dz-home-v2-ad"><AdPlacement placementKey="home_mid" /></div>

      <section className="dz-home-v2-final-cta container">
        <BrandLogo compact className="dz-home-v2-final-logo" alt="DZ Rewards" />
        <h2>ابدأ رحلتك مع DZ Rewards</h2>
        <p>أنشئ حسابك مجاناً واكتشف العروض والمهام المتاحة.</p>
        <a className="dz-home-v2-button dz-home-v2-button-primary" href={sessionUser ? "/dashboard" : "/register"}>
          {sessionUser ? "الذهاب إلى حسابي" : "إنشاء حساب الآن"} <span aria-hidden="true">↗</span>
        </a>
      </section>

      <footer className="dz-home-v2-footer">
        <div className="container">
          <BrandLogo compact className="dz-home-v2-footer-logo" alt="DZ Rewards" />
          <nav aria-label="روابط مساعدة">
            <a href="/about">عن المنصة</a>
            <a href="/support">المساعدة</a>
            <a href="/contact">اتصل بنا</a>
            <a href="/privacy">الخصوصية</a>
            <a href="/terms">الشروط</a>
          </nav>
          <p>© 2026 DZ Rewards — جميع الحقوق محفوظة</p>
        </div>
      </footer>
    </main>
  );
}
