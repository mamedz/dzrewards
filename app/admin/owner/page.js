"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";

const groups = [
  {
    title: "الهوية والتصميم",
    description: "إدارة شكل المنصة ومحتواها المرئي.",
    items: [
      ["/admin/design", "استوديو التصميم", "الألوان، معاينة التصميم، وتحرير الصفحات والقائمة", "🎨", "متاح"],
      ["/admin/brand", "الهوية والشعار", "اسم DZ Rewards والشعار وأيقونة الموقع", "🏷️", "متاح"],
      ["/admin/banners", "البنرات", "الصور والروابط والترتيب والتفعيل", "🖼️", "متاح"],
    ],
  },
  {
    title: "المال والمكافآت",
    description: "الأدوات المالية الحالية مع فصل الإعدادات التي تحتاج إلى بناء آمن.",
    items: [
      ["/admin/withdrawals", "المستخدمون والسحوبات", "مراجعة طلبات السحب وإدارة المستخدمين وفق الصلاحيات", "💳", "متاح"],
      ["/admin/tasks", "المهام وشروط السحب", "المهام ومكافآتها وإلزام إنجازها قبل السحب", "☑️", "متاح"],
      ["", "سياسة النقاط والتحويل", "تغيير سعر النقاط وقواعد التحويل من إعداد مركزي موثق", "🪙", "قيد التجهيز"],
      ["", "طرق الدفع وحدود السحب", "إدارة الطرق والحدود والتحقق قبل اعتماد أي تغيير", "🏦", "قيد التجهيز"],
    ],
  },
  {
    title: "العروض والإعلانات",
    description: "إدارة مصادر العروض ومواضع الإعلانات دون كسر تكاملات الشركاء.",
    items: [
      ["/admin/offer-progress", "تقدم العروض", "متابعة مراحل العروض وحالات التأكيد والنقاط", "📈", "متاح"],
      ["/admin/ads", "مواضع الإعلانات", "إعداد الوحدات والروابط والأجهزة ومواضع الظهور", "📢", "متاح"],
      ["", "مصادر العروض", "تشغيل المصادر وإيقافها وإعداداتها واختبار postback", "🔌", "قيد التجهيز"],
    ],
  },
  {
    title: "المستخدمون والتواصل",
    description: "إدارة الحسابات والتواصل ومراجعة العمليات.",
    items: [
      ["/admin/permissions", "صلاحيات المشرفين", "منح وسحب كل صلاحية بصورة مستقلة؛ المالك فقط", "🛡️", "متاح"],
      ["/admin/messages", "رسائل المستخدمين", "متابعة المحادثات والرد على المستخدمين", "✉️", "متاح"],
      ["/admin/notifications", "الإشعارات", "إرسال إشعارات عامة أو موجهة", "🔔", "متاح"],
      ["", "سجل تغييرات الإدارة", "تسجيل من غيّر الإعداد ومتى والقيمة السابقة والجديدة", "📋", "قيد التجهيز"],
    ],
  },
  {
    title: "الحماية وتشغيل الموقع",
    description: "إعدادات حساسة لا تُتاح إلا بعد وضع تحقق وتراجع آمن.",
    items: [
      ["/admin/registration", "إعدادات التسجيل", "الحقول الظاهرة والاختيارية والإجبارية", "📝", "متاح"],
      ["", "الحماية والصيانة", "إدارة وضع الصيانة وقواعد الأمان والتنبيهات", "🔒", "قيد التجهيز"],
    ],
  },
];

export default function OwnerControlCenterPage() {
  const router = useRouter();
  const [state, setState] = useState("checking");

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) { router.replace("/login"); return; }
      if (auth.user.id !== OWNER_ID) { router.replace("/admin"); return; }
      if (active) setState("ready");
    })();
    return () => { active = false; };
  }, [router]);

  if (state !== "ready") {
    return <main className="container" style={{ maxWidth: 1050, paddingTop: 40, minHeight: "70vh" }}>جارٍ التحقق من حساب المالك...</main>;
  }

  const available = groups.flatMap(group => group.items).filter(item => item[0]).length;
  const planned = groups.flatMap(group => group.items).filter(item => !item[0]).length;

  return (
    <main className="container" style={{ maxWidth: 1120, paddingTop: 26, paddingBottom: 60, minHeight: "75vh" }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link>
      </header>

      <section className="admin-hero" style={{ marginTop: 20 }}>
        <p className="admin-kicker">OWNER ONLY / MASTER CONTROL</p>
        <h1>مركز تحكم المالك</h1>
        <p>المكان الرئيسي لإدارة DZ Rewards. جميع الأقسام هنا مخصصة لحساب المالك، مع إبقاء صلاحيات المشرفين منفصلة.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
          <span className="admin-stat">الأقسام المتاحة: {available}</span>
          <span className="admin-stat">إعدادات تحتاج تجهيزاً: {planned}</span>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18, border: "1px solid var(--border, #31513e)" }}>
        <strong>حماية التغييرات الحساسة</strong>
        <p style={{ marginBottom: 0, lineHeight: 1.8, color: "var(--muted)" }}>
          الإعدادات التي تؤثر في أرصدة المستخدمين أو السحب أو صلاحيات الإدارة لن تُغيّر إلا عبر عمليات محمية تتحقق من هوية المالك، مع سجل تدقيق وإمكانية تراجع حيثما أمكن. لا تُمنح صلاحيات تلقائية لأي مشرف.
        </p>
      </section>

      {groups.map(group => (
        <section key={group.title} style={{ marginTop: 24 }}>
          <div style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>{group.title}</h2>
            <p style={{ color: "var(--muted)", margin: "5px 0 0" }}>{group.description}</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,245px),1fr))", gap: 13 }}>
            {group.items.map(([href, title, description, icon, status]) => (
              <article key={title} className="card" style={{ padding: 18, minHeight: 158, display: "flex", flexDirection: "column", gap: 9, border: "1px solid var(--border, #31513e)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 25 }}>{icon}</span>
                  <span style={{ fontSize: 11, color: href ? "var(--green)" : "var(--gold)", border: "1px solid var(--border)", borderRadius: 20, padding: "4px 9px" }}>{status}</span>
                </div>
                <h3 style={{ margin: 0 }}>{title}</h3>
                <p style={{ color: "var(--muted)", lineHeight: 1.7, fontSize: 13, margin: 0, flex: 1 }}>{description}</p>
                {href ? (
                  <Link href={href} className="btn btn-outline" style={{ alignSelf: "flex-start", textDecoration: "none" }}>فتح الإعدادات ←</Link>
                ) : (
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>سيُضاف بعد تجهيز الحماية وسجل التغييرات.</span>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
