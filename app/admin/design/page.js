"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const defaults = {
  bg: "#070c0a",
  surface: "#101a15",
  green: "#16c784",
  gold: "#e0bd68",
  text: "#f5f8f6",
  muted: "#a4b2aa",
  border: "#31513e",
};

const fields = [
  ["bg", "خلفية الموقع"],
  ["surface", "لون البطاقات"],
  ["green", "الأخضر الأساسي"],
  ["gold", "الذهبي"],
  ["text", "لون النص"],
  ["muted", "النص الثانوي"],
  ["border", "حدود البطاقات"],
];

export default function DesignStudioPage() {
  const [colors, setColors] = useState(defaults);
  const [saved, setSaved] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function applyTheme(theme) {
    const root = document.documentElement;
    root.style.setProperty("--bg", theme.bg);
    root.style.setProperty("--surface", theme.surface);
    root.style.setProperty("--green", theme.green);
    root.style.setProperty("--gold", theme.gold);
    root.style.setProperty("--text", theme.text);
    root.style.setProperty("--muted", theme.muted);
    root.style.setProperty("--border", theme.border);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user?.user) { window.location.href = "/login"; return; }
      const { data: admin, error: authError } = await supabase.rpc("dz_has_admin_permission", { p_permission: "manage_design" });
      if (authError || admin !== true) { window.location.href = "/dashboard"; return; }
      const { data, error: loadError } = await supabase.rpc("admin_get_dz_design_draft");
      if (!active) return;
      if (loadError) {
        setError("إعدادات التصميم غير مفعّلة بعد. يلزم تطبيق تحديث قاعدة البيانات أولاً.");
      } else if (data) {
        const theme = { ...defaults, ...data };
        setColors(theme); setSaved(theme); applyTheme(theme);
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  function update(key, value) {
    const next = { ...colors, [key]: value };
    setColors(next);
    applyTheme(next);
  }

  async function save() {
    setSaving(true); setError(""); setMessage("");
    const { error: saveError } = await supabase.rpc("admin_save_dz_design_settings", {
      p_settings: colors,
    });
    setSaving(false);
    if (saveError) { setError(saveError.message); return; }
    setSaved(colors);
    setMessage("حُفظت المسودة فقط. لن يرى الزوار التغييرات قبل النشر.");
  }


  async function publish() {
    setSaving(true); setError(""); setMessage("");
    const { error: publishError } = await supabase.rpc("admin_publish_dz_design_settings");
    setSaving(false);
    if (publishError) { setError(publishError.message); return; }
    setMessage("تم نشر التصميم المحفوظ بنجاح.");
  }

  async function restorePrevious() {
    if (!window.confirm("هل تريد استعادة التصميم المنشور السابق؟")) return;
    setSaving(true); setError(""); setMessage("");
    const { error: restoreError } = await supabase.rpc("admin_restore_previous_dz_design");
    if (restoreError) { setSaving(false); setError(restoreError.message); return; }
    const { data } = await supabase.rpc("admin_get_dz_design_draft");
    const theme = { ...defaults, ...(data || {}) };
    setColors(theme); setSaved(theme); applyTheme(theme);
    setSaving(false);
    setMessage("تمت استعادة التصميم السابق.");
  }

  function reset() {
    setColors(saved);
    applyTheme(saved);
    setMessage("تم إلغاء التعديلات غير المحفوظة.");
  }

  return (
    <main className="container" style={{ maxWidth: 1050, paddingTop: 28, paddingBottom: 60, minHeight: "75vh" }}>
      <header className="site-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Link href="/admin/owner" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/admin/owner" className="btn btn-outline">مركز تحكم المالك</Link>
      </header>
      <section className="admin-hero" style={{ marginTop: 20 }}>
        <p className="admin-kicker">DZ REWARDS / DESIGN STUDIO</p>
        <h1>استوديو تصميم الموقع</h1>
        <p>تحكم في هوية الموقع وألوانه وبنراته من مكان واحد، وعاين النتيجة قبل اعتمادها.</p>
      </section>

      <section className="card" style={{ marginTop: 20, border: "1px solid var(--green)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div><p className="admin-kicker">VISUAL PAGE BUILDER</p><h2>محرر التصميم المرئي</h2><p>معاينة مصغّرة للصفحة وأدوات جانبية لإضافة الأقسام والأزرار والروابط وتعديل الهوية العامة.</p></div>
        <Link href="/admin/design/visual" className="btn">فتح محرر التصميم ←</Link>
      </section>

      <section className="cards" style={{ marginTop: 20 }}>
        <Link href="/admin/design/pages" className="card" style={{ textDecoration: "none" }}>
          <div style={{ fontSize: 30 }}>📱</div><h2>محرر الصفحات والقائمة</h2>
          <p>تخصيص كل صفحة بشكل مستقل والتحكم في عناصر قائمة الخطوط الثلاثة وترتيبها.</p>
          <strong style={{ color: "var(--green)" }}>فتح محرر الصفحات ←</strong>
        </Link>
        <Link href="/admin/brand" className="card" style={{ textDecoration: "none" }}>
          <div style={{ fontSize: 30 }}>🎨</div><h2>الشعار والهوية</h2>
          <p>تغيير الشعار الرئيسي وأيقونة الموقع واسم المنصة.</p>
          <strong style={{ color: "var(--green)" }}>فتح إعدادات الهوية ←</strong>
        </Link>
        <Link href="/admin/banners" className="card" style={{ textDecoration: "none" }}>
          <div style={{ fontSize: 30 }}>🖼️</div><h2>البنرات والصور</h2>
          <p>رفع البنرات وتعديل الصور والروابط وترتيب ظهورها أو إيقافها.</p>
          <strong style={{ color: "var(--green)" }}>إدارة البنرات ←</strong>
        </Link>
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <h2>ألوان التصميم العام</h2>
        <p>عاين الألوان هنا، ثم احفظها كمسودة. لا يتغير مظهر الموقع للزوار إلا بعد الضغط على «اعتماد ونشر التصميم».</p>
        {error ? <p role="alert" style={{ color: "#ff9e91" }}>{error}</p> : null}
        {message ? <p role="status" style={{ color: "var(--green)" }}>{message}</p> : null}
        {loading ? <p>جارٍ تحميل إعدادات التصميم...</p> : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14, marginTop: 18 }}>
              {fields.map(([key, label]) => (
                <label key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12, border: "1px solid var(--border)", borderRadius: 12 }}>
                  <span>{label}</span>
                  <input aria-label={label} type="color" value={colors[key]} onChange={e => update(key, e.target.value)} style={{ width: 54, height: 42, padding: 3, border: 0, background: "transparent" }} />
                </label>
              ))}
            </div>
            <div style={{ marginTop: 20, padding: 20, borderRadius: 16, background: "var(--bg)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--muted)" }}>معاينة مباشرة</small>
              <div style={{ marginTop: 12, padding: 18, borderRadius: 14, background: "var(--surface)", border: "1px solid var(--border)" }}>
                <strong style={{ color: "var(--gold)", fontSize: 22 }}>DZ Rewards</strong>
                <h3 style={{ margin: "10px 0", color: "var(--text)" }}>اربح المكافآت بكل سهولة</h3>
                <p style={{ color: "var(--muted)", lineHeight: 1.8 }}>هذا نموذج لمعاينة ألوان الخلفية والبطاقات والنصوص.</p>
                <button type="button" className="btn" style={{ marginTop: 12 }}>زر تجريبي</button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
              <button className="btn btn-outline" onClick={save} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ كمسودة"}</button>
              <button className="btn" onClick={publish} disabled={saving}>اعتماد ونشر التصميم</button>
              <button className="btn btn-outline" onClick={restorePrevious} disabled={saving}>استعادة التصميم السابق</button>
              <button className="btn btn-outline" onClick={reset}>إلغاء التعديلات</button>
            </div>
          </>
        )}
      </section>
      <section className="card" style={{ marginTop: 20 }}>
        <h2>الخطوة التالية: تخطيط الصفحات</h2>
        <p>سيتم توسيع الاستوديو للتحكم في ترتيب أقسام الصفحة الرئيسية ومكونات الهاتف والحاسوب كلٌ على حدة، مع الحفاظ على وظائف الموقع الحالية.</p>
      </section>
    </main>
  );
}
