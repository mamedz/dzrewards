"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const sections = [
  { href: "/admin/design", icon: "✨", title: "استوديو تصميم الموقع", description: "التحكم في الألوان والشعار والبنرات ومعاينة التصميم من مكان واحد." },
  { href: "/admin/permissions", icon: "🛡️", title: "صلاحيات المشرفين", description: "تحكم المالك في صلاحيات كل مشرف بشكل مستقل." },
  { href: "/admin/registration", icon: "📝", title: "إعدادات إنشاء الحساب", description: "التحكم في حقول تاريخ الميلاد والولاية ورقم الهاتف وجعلها اختيارية أو إجبارية." },
  { href: "/admin/withdrawals", icon: "💳", title: "المستخدمون وطلبات السحب", description: "إدارة الحسابات والأرصدة وطلبات السحب والصلاحيات." },
  { href: "/admin/messages", icon: "✉️", title: "رسائل المستخدمين", description: "عرض محادثات الدعم والرد على كل مستخدم بشكل منفصل." },
  { href: "/admin/notifications", icon: "🔔", title: "إرسال الإشعارات", description: "إرسال إعلان عام أو تنبيه لمستخدمين محددين." },
  { href: "/admin/tasks", icon: "☑️", title: "إدارة المهام", description: "إنشاء المهام، إعداد مهام الأعضاء الجدد، وإسناد مهام جماعية ومراجعة الإنجاز." },
  { href: "/admin/offer-progress", icon: "📈", title: "متابعة تقدم العروض", description: "عرض العروض التي بدأها المستخدمون ومراحل الإنجاز وتأكيدات الشريك والنقاط المستلمة." },
  { href: "/admin/banners", icon: "🖼️", title: "إدارة البنرات", description: "رفع حتى أربعة بنرات، وتحديد ترتيب العرض والروابط من لوحة الإدارة." },
  { href: "/admin/brand", icon: "🎨", title: "الهوية البصرية والشعار", description: "تغيير الشعار الرئيسي وأيقونة الموقع واسم المنصة من مكان واحد." },
];

export default function AdminHomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) { router.replace("/login"); return; }
      const { data, error } = await supabase.rpc("is_current_user_admin");
      if (!active) return;
      if (error || data !== true) { router.replace("/dashboard"); return; }
      setAllowed(true);
      setChecking(false);
    })();
    return () => { active = false; };
  }, [router]);

  if (checking || !allowed) {
    return <main className="container" style={{ maxWidth: 1000, paddingTop: 40, minHeight: "70vh" }}>جارٍ التحقق من صلاحيات الإدارة...</main>;
  }

  return (
    <main className="container" style={{ maxWidth: 1050, paddingTop: 28, minHeight: "70vh" }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link>
      </header>
      <section className="admin-hero" style={{ marginTop: 20 }}>
        <p className="admin-kicker">DZ REWARDS / ADMINISTRATION</p>
        <h1>مركز إدارة المنصة</h1>
        <p>مرحباً بك. اختر القسم الذي تريد إدارته.</p>
      </section>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 16, marginTop: 22 }}>
        {sections.map((section) => (
          <Link key={section.href} href={section.href} className="card" style={{ display: "block", padding: 22, textDecoration: "none", minHeight: 150, border: "1px solid var(--border, #294438)" }}>
            <span style={{ fontSize: 28 }}>{section.icon}</span>
            <h2 style={{ margin: "12px 0 8px" }}>{section.title}</h2>
            <p style={{ margin: 0, lineHeight: 1.8, color: "var(--muted, #a8b5ad)" }}>{section.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
