"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { BrandLogo } from "../components/BrandProvider";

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



  return (
    <main className="dz-home-v2">
      <section className="dz-home-v2-hero">
        <div className="dz-home-v2-hero-inner">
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
            <svg className="dz-home-v2-payout-logo dz-home-v2-payout-logo-baridi" viewBox="0 0 96 64" role="img" aria-label="رمز بريدي موب"><rect x="2" y="2" width="92" height="60" rx="13" fill="#f8fbff" stroke="#d8b400" strokeWidth="2"/><rect x="34" y="9" width="28" height="46" rx="6" fill="#174d98"/><rect x="37" y="13" width="22" height="34" rx="2" fill="#f8fbff"/><rect x="43" y="50" width="10" height="2.5" rx="1.2" fill="#e6bd00"/><path d="M22 20c-5 5-5 19 0 24M74 20c5 5 5 19 0 24" fill="none" stroke="#e6bd00" strokeWidth="4" strokeLinecap="round"/><path d="M15 13c-9 9-9 29 0 38M81 13c9 9 9 29 0 38" fill="none" stroke="#174d98" strokeWidth="2.5" strokeLinecap="round"/></svg>
            <strong>بريدي موب</strong>
          </a>
          <a href="/withdrawals" className="dz-home-v2-payout dz-home-v2-flexy">
            <svg className="dz-home-v2-payout-logo dz-home-v2-payout-logo-flexy" viewBox="0 0 180 90" role="img" aria-label="رمز فليكسي"><defs><linearGradient id="flexyGold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ffe27a"/><stop offset="1" stopColor="#d7a92c"/></linearGradient></defs><rect x="3" y="3" width="174" height="84" rx="17" fill="#071b11" stroke="#19c77b" strokeWidth="3"/><rect x="13" y="13" width="35" height="64" rx="8" fill="#0e3020" stroke="url(#flexyGold)" strokeWidth="2"/><rect x="24" y="20" width="13" height="3" rx="1.5" fill="#d7b45a"/><circle cx="30.5" cy="68" r="3" fill="#d7b45a"/><path d="M70 24h85M70 43h65" stroke="#19c77b" strokeWidth="4" strokeLinecap="round"/><text x="112" y="69" textAnchor="middle" fontSize="23" fontWeight="900" fontFamily="Arial,sans-serif" fill="url(#flexyGold)">FLEXY</text></svg>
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
