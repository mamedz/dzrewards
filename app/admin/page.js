"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const sections = [
  { href: "/admin/design", permission: "manage_design", icon: "✨", title: "استوديو تصميم الموقع", description: "التحكم في الألوان والشعار والبنرات ومعاينة التصميم من مكان واحد." },
  { href: "/admin/permissions", icon: "🛡️", title: "صلاحيات المشرفين", description: "تحكم المالك في صلاحيات كل مشرف بشكل مستقل." },
  { href: "/admin/registration", permission: null, icon: "📝", title: "إعدادات إنشاء الحساب", description: "التحكم في حقول تاريخ الميلاد والولاية ورقم الهاتف وجعلها اختيارية أو إجبارية." },
  { href: "/admin/withdrawals", permission: "view_withdrawals", icon: "💳", title: "المستخدمون وطلبات السحب", description: "إدارة الحسابات والأرصدة وطلبات السحب والصلاحيات." },
  { href: "/admin/messages", permission: "manage_messages", icon: "✉️", title: "رسائل المستخدمين", description: "عرض محادثات الدعم والرد على كل مستخدم بشكل منفصل." },
  { href: "/admin/notifications", permission: "manage_notifications", icon: "🔔", title: "إرسال الإشعارات", description: "إرسال إعلان عام أو تنبيه لمستخدمين محددين." },
  { href: "/admin/tasks", permission: ["manage_tasks", "review_tasks"], icon: "☑️", title: "إدارة المهام", description: "إنشاء المهام، إعداد مهام الأعضاء الجدد، وإسناد مهام جماعية ومراجعة الإنجاز." },
  { href: "/admin/offer-progress", permission: "view_offer_progress", icon: "📈", title: "متابعة تقدم العروض", description: "عرض العروض التي بدأها المستخدمون ومراحل الإنجاز وتأكيدات الشريك والنقاط المستلمة." },
  { href: "/admin/banners", permission: "manage_banners", icon: "🖼️", title: "إدارة البنرات", description: "رفع حتى أربعة بنرات، وتحديد ترتيب العرض والروابط من لوحة الإدارة." },
  { href: "/admin/ads", permission: "manage_ads", icon: "📢", title: "إدارة الإعلانات", description: "إعداد AdSense والشبكات الخارجية واختيار أماكن ظهور الإعلانات." },
  { href: "/admin/brand", permission: "manage_brand", icon: "🎨", title: "الهوية البصرية والشعار", description: "تغيير الشعار الرئيسي وأيقونة الموقع واسم المنصة من مكان واحد." },
];

export default function AdminHomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [visibleSections, setVisibleSections] = useState([]);\n  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) { router.replace("/login"); return; }
      const { data, error } = await supabase.rpc("is_current_user_admin");
      if (!active) return;
      if (error || data !== true) { router.replace("/dashboard"); return; }
      const owner = auth.user.id === "759cc57e-4808-4513-9bbe-7d3772cd03a3";\n      setIsOwner(owner);
      const checks = await Promise.all(sections.map(async (section) => {
        if (owner) return [section.href, true];
        if (!section.permission) return [section.href, false];
        const keys = Array.isArray(section.permission) ? section.permission : [section.permission];
        const results = await Promise.all(keys.map(p_permission => supabase.rpc("dz_has_admin_permission", { p_permission })));
        return [section.href, results.some(result => !result.error && result.data === true)];
      }));
      if (!active) return;
      const permitted = new Set(checks.filter(([, ok]) => ok).map(([href]) => href));
      setVisibleSections(sections.filter(section => permitted.has(section.href)));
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
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>\n          {isOwner ? <Link href="/admin/owner" className="btn">مركز تحكم المالك</Link> : null}\n          <Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link>\n        </div>
      </header>
      <section className="admin-hero" style={{ marginTop: 20 }}>
        <p className="admin-kicker">DZ REWARDS / ADMINISTRATION</p>
        <h1>مركز إدارة المنصة</h1>
        <p>مرحباً بك. اختر القسم الذي تريد إدارته.</p>
      </section>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 16, marginTop: 22 }}>
        {visibleSections.map((section) => (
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
