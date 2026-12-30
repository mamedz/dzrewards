"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { BrandLogo } from "../components/BrandProvider";
import AdPlacement from "../components/AdPlacement";

const quickLinks = [
  { href: "/offers", icon: "✦", title: "العروض", description: "اكتشف فرصاً جديدة واربح النقاط" },
  { href: "/tasks", icon: "✓", title: "المهام", description: "أنجز المهام المتاحة بسهولة" },
  { href: "/wallet", icon: "◈", title: "المحفظة", description: "تابع رصيدك وحركة نقاطك" },
  { href: "/withdrawals", icon: "↗", title: "السحب", description: "اطلب سحب مكافآتك" },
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
      if (active && !error) setBanners(data || []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => setActiveBanner((current) => (current + 1) % banners.length), 6000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const banner = banners[activeBanner];

  return (
    <main className="dz-landing">
      <section className="dz-landing-hero">
        <div className="container">
          <div className="dz-landing-banner">
            {banner?.image_url ? (
              <a href={banner.link_url || "#"} onClick={(event) => { if (!banner.link_url) event.preventDefault(); }} target={banner.link_url ? "_blank" : undefined} rel="noopener noreferrer" aria-label={banner.title || "DZ Rewards"}>
                <img src={banner.image_url} alt={banner.alt_text || banner.title || "DZ Rewards"} />
              </a>
            ) : (
              <img src="/brand/dz-rewards-home-banner.svg" alt="DZ Rewards — منصة المكافآت الجزائرية" />
            )}
          </div>
          {banners.length > 1 ? (
            <div className="dz-landing-dots" aria-label="اختيار البنر">
              {banners.map((item, index) => <button key={item.id} type="button" className={index === activeBanner ? "active" : ""} aria-label={"البنر " + (index + 1)} onClick={() => setActiveBanner(index)} />)}
            </div>
          ) : null}

          <div className="dz-landing-copy">
            <span className="dz-landing-kicker">منصة المكافآت الجزائرية</span>
            <h1>أنجز، اجمع النقاط، <em>واكسب المكافآت</em></h1>
            <p>تجربة بسيطة تجمع العروض والمهام ورصيدك وطلبات السحب في مكان واحد.</p>
            <div className="dz-landing-actions">
              <a className="dz-landing-primary" href={sessionUser ? "/dashboard" : "/register"}>{sessionUser ? "الذهاب إلى حسابي" : "ابدأ الآن مجاناً"} <span aria-hidden="true">←</span></a>
              <a className="dz-landing-secondary" href="/offers">استكشف العروض</a>
            </div>
          </div>
        </div>
      </section>

      <section className="dz-landing-shortcuts container" aria-label="خدمات المنصة">
        {quickLinks.map((item) => (
          <a className="dz-landing-shortcut" href={item.href} key={item.href}>
            <span className="dz-landing-shortcut-icon" aria-hidden="true">{item.icon}</span>
            <span className="dz-landing-shortcut-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
            <span className="dz-landing-arrow" aria-hidden="true">←</span>
          </a>
        ))}
      </section>

      <section className="dz-landing-how container">
        <div className="dz-landing-section-heading">
          <span>ثلاث خطوات فقط</span>
          <h2>كيف تبدأ؟</h2>
        </div>
        <div className="dz-landing-steps">
          <article><b>01</b><strong>أنشئ حسابك</strong><p>سجّل مجاناً في دقائق.</p></article>
          <article><b>02</b><strong>أكمل العروض</strong><p>اختر العروض والمهام المتاحة.</p></article>
          <article><b>03</b><strong>اسحب مكافآتك</strong><p>تابع نقاطك واطلب السحب.</p></article>
        </div>
      </section>

      <div className="dz-landing-ad"><AdPlacement placementKey="home_mid" /></div>

      <footer className="dz-landing-footer">
        <div className="container">
          <BrandLogo compact className="dz-landing-footer-logo" alt="DZ Rewards" />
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
