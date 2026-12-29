"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { BrandLogo, useBrand } from "../../../components/BrandProvider";

export default function AdminBrandPage() {
  const { brand, refreshBrand } = useBrand();
  const [siteName, setSiteName] = useState("DZ Rewards");
  const [logoFile, setLogoFile] = useState(null);
  const [iconFile, setIconFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [iconPreview, setIconPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setSiteName(brand.site_name || "DZ Rewards"); }, [brand.site_name]);
  useEffect(() => {
    if (!logoFile) { setLogoPreview(""); return; }
    const url = URL.createObjectURL(logoFile); setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);
  useEffect(() => {
    if (!iconFile) { setIconPreview(""); return; }
    const url = URL.createObjectURL(iconFile); setIconPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [iconFile]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) { window.location.href = "/login"; return; }
      const { data, error: adminError } = await supabase.rpc("dz_has_admin_permission", { p_permission: "manage_brand" });
      if (!active) return;
      if (adminError || data !== true) { window.location.href = "/admin"; }
    })();
    return () => { active = false; };
  }, []);

  async function upload(file, prefix) {
    if (!file) return null;
    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) {
      throw new Error("الصيغ المسموحة PNG وJPG وWebP وSVG.");
    }
    if (file.size > 2 * 1024 * 1024) throw new Error("يجب ألا يتجاوز حجم كل صورة 2 ميغابايت.");
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("dz-brand-assets").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    return supabase.storage.from("dz-brand-assets").getPublicUrl(path).data.publicUrl;
  }

  async function save(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const logoUrl = await upload(logoFile, "logos");
      const iconUrl = await upload(iconFile, "icons");
      const { error: saveError } = await supabase.rpc("admin_save_dz_brand_settings", {
        p_site_name: siteName.trim(),
        p_logo_url: logoUrl,
        p_icon_url: iconUrl,
      });
      if (saveError) throw saveError;
      await refreshBrand();
      setLogoFile(null); setIconFile(null);
      setNotice("تم حفظ الهوية البصرية. ستظهر التغييرات في صفحات الموقع والأجهزة بعد تحديث الصفحة.");
    } catch (e) {
      setError(e.message || "تعذر حفظ الهوية البصرية.");
    } finally { setSaving(false); }
  }

  return <main className="container" style={{ maxWidth: 900, paddingTop: 28, minHeight: "70vh" }}>
    <header className="site-header"><Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></header>
    <section className="admin-hero"><p className="admin-kicker">DZ REWARDS / BRAND IDENTITY</p><h1>إدارة الهوية البصرية</h1><p>غيّر الشعار الرئيسي وأيقونة الموقع واسم المنصة من مكان واحد.</p></section>
    {error ? <p role="alert" style={{ color: "#f99" }}>{error}</p> : null}
    {notice ? <p role="status" style={{ color: "#36d889" }}>{notice}</p> : null}
    <section className="card" style={{ marginTop: 18 }}>
      <h2>معاينة الهوية الحالية</h2>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 22, flexWrap: "wrap", padding: 20 }}>
        <div style={{ textAlign: "center" }}><BrandLogo className="brand-admin-preview-logo" /><small style={{ display: "block", marginTop: 8 }}>الشعار الرئيسي</small></div>
        <div style={{ textAlign: "center" }}><BrandLogo compact className="brand-admin-preview-icon" /><small style={{ display: "block", marginTop: 8 }}>أيقونة الموقع</small></div>
      </div>
    </section>
    <form className="card" style={{ marginTop: 18, display: "grid", gap: 14 }} onSubmit={save}>
      <label>اسم المنصة<input required minLength={2} maxLength={80} value={siteName} onChange={e => setSiteName(e.target.value)} /></label>
      <label>الشعار الرئيسي (PNG / JPG / WebP / SVG، حتى 2MB)<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e => setLogoFile(e.target.files?.[0] || null)} /></label>
      {logoPreview ? <img src={logoPreview} alt="معاينة الشعار الجديد" style={{ width: "100%", maxHeight: 150, objectFit: "contain", background: "#07140e", borderRadius: 12, padding: 12 }} /> : null}
      <label>أيقونة الموقع وFavicon (PNG / JPG / WebP / SVG، حتى 2MB)<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e => setIconFile(e.target.files?.[0] || null)} /></label>
      {iconPreview ? <img src={iconPreview} alt="معاينة الأيقونة الجديدة" style={{ width: 96, height: 96, objectFit: "contain", background: "#07140e", borderRadius: 12, padding: 10 }} /> : null}
      <p style={{ color: "var(--muted, #a8b5ad)", lineHeight: 1.8, margin: 0 }}>اترك خانة الصورة فارغة للاحتفاظ بالشعار الحالي. لن يتغير الشعار الحالي إلا بعد حفظ صورة جديدة.</p>
      <button className="btn" disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ الهوية البصرية"}</button>
    </form>
  </main>;
}
