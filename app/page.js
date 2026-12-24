"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";


const activities = [
  {
    icon: "🎮",
    title: "الألعاب",
    description: "اكتشف ألعاباً جديدة وأكمل التحديات المتاحة.",
    tag: "Gaming",
  },
  {
    icon: "📊",
    title: "الاستطلاعات",
    description: "شارك برأيك في استطلاعات الرأي المؤهلة.",
    tag: "Surveys",
  },
  {
    icon: "🎁",
    title: "العروض والمهام",
    description: "اكتشف العروض والمهام من شركائنا.",
    tag: "Offers",
  },
];

export default function Home() {
  const [sessionUser, setSessionUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setSessionUser(session?.user || null);
      setAuthChecked(true);
    });

    // Read the locally persisted session first. This avoids a transient
    // unauthenticated homepage while getUser() waits for a network roundtrip.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Homepage session check failed:", error.message);
      }
      setSessionUser(data?.session?.user || null);
      setAuthChecked(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <main>
      <header className="site-header">
        <div className="container" style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "15px",
          flexWrap: "wrap"
        }}>
          <a href="/" className="logo">
            <span className="logo-mark">DZ</span>
            <span>
              DZ <span style={{color:"var(--gold)"}}>REWARDS</span>
            </span>
          </a>

          <nav style={{
            display:"flex",
            alignItems:"center",
            gap:"20px",
            flexWrap:"wrap"
          }}>
            <a href="#activities">اكتشف</a>
            <a href="#how">كيف تعمل؟</a>
            <a href="/about">من نحن</a>
            <a href="/contact">تواصل معنا</a>
          </nav>

          <div style={{display:"flex",gap:"10px"}}>
            {authChecked && sessionUser ? (
              <a href="/dashboard" className="btn">لوحة المستخدم</a>
            ) : (
              <><a href="/login" className="btn btn-outline">دخول</a><a href="/register" className="btn">إنشاء حساب</a></>
            )}
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="container">
          <div style={{
            display:"inline-block",
            color:"var(--gold)",
            border:"1px solid var(--border)",
            borderRadius:"30px",
            padding:"8px 18px",
            marginBottom:"22px"
          }}>
            ✦ منصة المكافآت الرقمية
          </div>

          <h1>
            اكتشف. أنجز.
            <span> واكسب المكافآت.</span>
          </h1>

          <p>
            مرحباً بك في DZ Rewards، منصتك لاكتشاف الألعاب
            والاستطلاعات والعروض الرقمية في مكان واحد.
          </p>

          <div style={{
            display:"flex",
            justifyContent:"center",
            gap:"12px",
            flexWrap:"wrap",
            marginTop:"30px"
          }}>
            <a href={sessionUser ? "/dashboard" : "/register"} className="btn">
              {sessionUser ? "العودة إلى حسابي ←" : "ابدأ الآن ←"}
            </a>
            <a href="#how" className="btn btn-outline">
              اكتشف كيف تعمل المنصة
            </a>
          </div>

          <div style={{
            marginTop:"55px",
            display:"flex",
            justifyContent:"center",
            gap:"35px",
            flexWrap:"wrap",
            color:"var(--muted)"
          }}>
            <span>🎮 ألعاب</span>
            <span>📊 استطلاعات</span>
            <span>🎁 عروض</span>
            <span>💎 مكافآت</span>
          </div>
        </div>
      </section>

      <section className="section" id="activities">
        <div className="container">
          <h2 className="section-title">اكتشف طرق المشاركة</h2>

          <p style={{
            color:"var(--muted)",
            marginBottom:"25px"
          }}>
            اختر النشاط الذي يناسبك واكتشف الفرص المتاحة.
          </p>

          <div className="cards">
            {activities.map((item) => (
              <article className="card" key={item.title}>
                <div style={{
                  fontSize:"36px",
                  marginBottom:"18px"
                }}>
                  {item.icon}
                </div>

                <span style={{
                  color:"var(--gold)",
                  fontSize:"12px"
                }}>
                  {item.tag}
                </span>

                <h3 style={{fontSize:"21px",marginTop:"8px"}}>
                  {item.title}
                </h3>

                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <h2 className="section-title">كيف تعمل DZ Rewards؟</h2>

          <div className="cards">
            <article className="card">
              <h3>01 — أنشئ حسابك</h3>
              <p>أنشئ حسابك للوصول إلى خدمات المنصة.</p>
            </article>

            <article className="card">
              <h3>02 — اختر نشاطاً</h3>
              <p>تصفح الأنشطة والعروض المتاحة لك.</p>
            </article>

            <article className="card">
              <h3>03 — اجمع النقاط</h3>
              <p>تُحتسب النقاط بعد التحقق من إتمام النشاط المؤهل.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section" id="about">
        <div className="container">
          <div className="card" style={{
            textAlign:"center",
            padding:"40px 25px",
            borderColor:"var(--gold)"
          }}>
            <div className="logo-mark" style={{
              margin:"0 auto 18px",
              width:"55px",
              height:"55px"
            }}>
              DZ
            </div>

            <h2 style={{fontSize:"27px"}}>
              مرحباً بك في{" "}
              <span style={{color:"var(--gold)"}}>
                DZ Rewards
              </span>
            </h2>

            <p style={{maxWidth:"650px",margin:"15px auto"}}>
              نعمل على بناء منصة مكافآت رقمية تهدف إلى جمع
              الأنشطة والعروض في تجربة سهلة ومنظمة للمستخدمين.
            </p>

            <a
              href="/about"
              className="btn btn-outline"
              style={{marginTop:"15px",display:"inline-block"}}
            >
              تعرف علينا أكثر
            </a>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="logo" style={{
            justifyContent:"center",
            marginBottom:"15px"
          }}>
            <span className="logo-mark">DZ</span>
            DZ REWARDS
          </div>

          <p>منصة المكافآت الجزائرية</p>

          <nav style={{
            display:"flex",
            justifyContent:"center",
            gap:"22px",
            flexWrap:"wrap",
            marginTop:"22px"
          }}>
            <a href="/about">من نحن</a>
            <a href="/contact">تواصل معنا</a>
            <a href="/privacy">سياسة الخصوصية</a>
            <a href="/terms">شروط الاستخدام</a>
          </nav>

          <p style={{fontSize:"12px",marginTop:"20px"}}>
            © 2026 DZ Rewards — جميع الحقوق محفوظة
          </p>

          <p style={{fontSize:"11px",marginTop:"12px"}}>
            المنصة في مرحلة التطوير. التسجيل والعروض والمكافآت والسحب
            غير مفعّلة حالياً.
          </p>
        </div>
      </footer>
    </main>
  );
}
