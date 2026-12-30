"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { BrandLogo } from "../components/BrandProvider";

export default function Home() {
  const [sessionUser, setSessionUser] = useState(null);
  const [banners, setBanners] = useState([]);
  const [activeBanner, setActiveBanner] = useState(0);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setSessionUser(session?.user || null);
      if (session?.user) window.location.replace("/dashboard");
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSessionUser(data?.session?.user || null);
      if (data?.session?.user) window.location.replace("/dashboard");
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc("get_active_dz_banners").then(({ data, error }) => {
      if (active && !error) setBanners(Array.isArray(data) ? data : []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => setActiveBanner(value => (value + 1) % banners.length), 5000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const banner = banners[activeBanner];
  return (
    <main className="dz-reference-home">
      <section className="dz-reference-hero">
        <div className="dz-reference-hero-copy">
          <span className="dz-reference-kicker">DZ REWARDS</span>
          <h1>أنجز العروض واربح المكافآت</h1>
          <p>منصة مكافآت تجمع العروض والمهام في مكان واحد.</p>
          <Link href={sessionUser ? "/dashboard" : "/register"} className="dz-reference-primary">ابدأ الآن <span>←</span></Link>
          <Link href="/login" className="dz-reference-secondary">لديك حساب؟ تسجيل الدخول</Link>
        </div>
        <div className="dz-reference-hero-art">
          {banner?.image_url ? <a href={banner.link_url || "/offers"} target={banner.link_url ? "_blank" : undefined} rel="noopener noreferrer"><img src={banner.image_url} alt={banner.alt_text || banner.title || "DZ Rewards"} /></a> : <img src="/brand/dz-rewards-home-banner.svg" alt="DZ Rewards" />}
        </div>
      </section>
      {banners.length > 1 ? <div className="dz-reference-dots">{banners.map((item,index)=><button key={item.id || index} type="button" aria-label={"البنر "+(index+1)} className={index===activeBanner?"active":""} onClick={()=>setActiveBanner(index)} />)}</div> : null}
      <section className="dz-reference-benefits" aria-label="مميزات المنصة">
        <div><span>▱</span><strong>عروض متنوعة</strong></div>
        <div><span>✓</span><strong>مهام بسيطة</strong></div>
        <div><span>▣</span><strong>مكافآت حقيقية</strong></div>
        <div><span>♧</span><strong>سحب سهل</strong></div>
      </section>
      <section className="dz-reference-steps">
        <h2>ابدأ واربح</h2>
        <div><Link href="/offers"><span>01</span><strong>اختر عرضاً</strong><small>تصفح الفرص المتاحة</small></Link><Link href="/tasks"><span>02</span><strong>أنجز المهمة</strong><small>اتبع التعليمات</small></Link><Link href="/wallet"><span>03</span><strong>اجمع النقاط</strong><small>تابع رصيدك</small></Link><Link href="/withdrawals"><span>04</span><strong>اسحب أرباحك</strong><small>اختر وسيلة السحب</small></Link></div>
      </section>
      <footer className="dz-reference-footer"><BrandLogo compact alt="DZ Rewards" /><nav><Link href="/about">عن المنصة</Link><Link href="/contact">اتصل بنا</Link><Link href="/privacy">الخصوصية</Link><Link href="/terms">الشروط</Link></nav><small>© 2026 DZ Rewards</small></footer>
    </main>
  );
}
