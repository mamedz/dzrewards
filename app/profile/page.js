"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth?.user) {
        router.replace("/login");
        return;
      }
      if (!active) return;

      setUser(auth.user);
      setName(auth.user.user_metadata?.full_name || "");

      const { data, error } = await supabase
        .from("profiles")
        .select("username, full_name, phone")
        .eq("id", auth.user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setMessage("تعذر تحميل بيانات الملف الشخصي.");
      } else if (data) {
        setUsername(data.username || "");
        setName(data.full_name || auth.user.user_metadata?.full_name || "");
        setPhone(data.phone || "");
      }
      setLoading(false);
    }

    loadProfile();
    return () => { active = false; };
  }, [router]);

  async function saveProfile(event) {
    event.preventDefault();
    if (!user) return;

    setSaving(true);
    setMessage("");

    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: name.trim(),
        username: username.trim() || null,
        phone: phone.trim() || null
      })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      setMessage(error ? "لم يتم حفظ التغييرات. تحقق من سياسات قاعدة البيانات." : "لم يُعثر على ملفك الشخصي لتحديثه.");
      setSaving(false);
      return;
    }

    const { error: authUpdateError } = await supabase.auth.updateUser({
      data: { full_name: name.trim() }
    });

    setSaving(false);
    setMessage(authUpdateError ? "تم تحديث الملف، لكن تعذر تحديث الاسم الظاهر في الحساب." : "تم حفظ بياناتك بنجاح.");
  }

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>جارٍ تحميل الملف الشخصي...</main>;

  return (
    <main className="container" style={{ paddingTop: 25, maxWidth: 850 }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">لوحة التحكم</Link>
      </header>

      <section className="hero">
        <p>إعدادات الحساب</p>
        <h1>ملفي الشخصي</h1>
        <p>حدّث بيانات التواصل والاسم المرتبط بحسابك.</p>
      </section>

      <section className="card">
        <p style={{ marginTop: 0 }}>البريد الإلكتروني: {user?.email}</p>
        <form onSubmit={saveProfile}>
          <label htmlFor="profile-name">الاسم الكامل</label>
          <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />

          <label htmlFor="profile-username" style={{ display: "block", marginTop: 16 }}>اسم المستخدم</label>
          <input id="profile-username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={30} placeholder="اختياري" />

          <label htmlFor="profile-phone" style={{ display: "block", marginTop: 16 }}>رقم الهاتف</label>
          <input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="اختياري" />

          <button className="btn" type="submit" disabled={saving} style={{ width: "100%", marginTop: 22 }}>
            {saving ? "جارٍ الحفظ..." : "حفظ التغييرات"}
          </button>
        </form>
        {message ? <p role="status" aria-live="polite">{message}</p> : null}
      </section>
    </main>
  );
}
