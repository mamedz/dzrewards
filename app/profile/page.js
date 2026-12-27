"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ProfilePage() {
  const router = useRouter();
  const { t } = useLocale();
  const [user, setUser] = useState(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [copied, setCopied] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (isPreviewAuthDisabled) {
        const demoUser = { id: "DEMO-ACCOUNT-ONLY", email: "preview@dzrewards.local", user_metadata: { full_name: "زائر المعاينة", username: "demo_user" } };
        setUser(demoUser);
        setName("زائر المعاينة");
        setUsername("demo_user");
        setPhone("—");
        setLoading(false);
        return;
      }

      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth?.user) {
        router.replace("/login");
        return;
      }
      const currentUser = auth.user;
      if (!active) return;
      setUser(currentUser);
      setName(currentUser.user_metadata?.full_name || "");
      setUsername(currentUser.user_metadata?.username || "");

      const { data, error } = await supabase
        .from("profiles")
        .select("username, full_name, phone, avatar_url")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (!active) return;
      if (error) {
        setMessage("تعذر تحميل بعض بيانات الملف الشخصي. يمكنك إعادة المحاولة.");
        setMessageType("error");
      } else if (data) {
        setUsername(data.username || currentUser.user_metadata?.username || "");
        setName(data.full_name || currentUser.user_metadata?.full_name || "");
        setPhone(data.phone || "");
        setAvatarUrl(data.avatar_url || currentUser.user_metadata?.avatar_url || "");
      } else {
        // Create the missing profile row for accounts registered before profile provisioning.
        const { error: createError } = await supabase.from("profiles").upsert({
          id: currentUser.id,
          username: currentUser.user_metadata?.username || null,
          full_name: currentUser.user_metadata?.full_name || null,
          avatar_url: currentUser.user_metadata?.avatar_url || null
        }, { onConflict: "id" });
        if (createError) {
          setMessage("تم تحميل الحساب، لكن تعذر إنشاء سجل الملف الشخصي. طبّق تحديث صلاحيات الملف الشخصي في قاعدة البيانات.");
          setMessageType("error");
        }
      }
      setLoading(false);
    }
    loadProfile();
    return () => { active = false; };
  }, [router]);

  async function copyId() {
    if (!user?.id) return;
    try {
      await navigator.clipboard.writeText(user.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage("تعذر نسخ المعرّف تلقائياً. يمكنك تحديده ونسخه يدوياً.");
      setMessageType("error");
    }
  }

  async function uploadAvatar(event) {
    if (isPreviewAuthDisabled) {
      setMessage("رفع الصور غير متاح في وضع المعاينة التجريبي.");
      setMessageType("info");
      return;
    }
    const file = event.target.files?.[0];
    if (!file || !user) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setMessage("اختر صورة JPG أو PNG أو WEBP بحجم لا يتجاوز 3MB.");
      setMessageType("error");
      event.target.value = "";
      return;
    }
    setUploadingAvatar(true);
    setMessage("");
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("dz-avatars").upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      setMessage("تعذر رفع الصورة: " + uploadError.message);
      setMessageType("error");
      setUploadingAvatar(false);
      return;
    }
    const { data: publicData } = supabase.storage.from("dz-avatars").getPublicUrl(path);
    const nextUrl = publicData?.publicUrl || "";
    const { error: saveError } = await supabase.from("profiles").update({ avatar_url: nextUrl }).eq("id", user.id);
    if (saveError) {
      setMessage("تم رفع الصورة لكن تعذر حفظ رابطها في الملف الشخصي.");
      setMessageType("error");
    } else {
      setAvatarUrl(nextUrl);
      await supabase.auth.updateUser({ data: { avatar_url: nextUrl } });
      setMessage("تم تحديث صورتك الشخصية بنجاح.");
      setMessageType("success");
    }
    setUploadingAvatar(false);
    event.target.value = "";
  }


  async function changePassword(event) {
    event.preventDefault();
    if (isPreviewAuthDisabled) {
      setMessage("تغيير كلمة المرور غير متاح في وضع المعاينة.");
      setMessageType("info");
      return;
    }
    setMessage("");
    if (!currentPassword || newPassword.length < 8 || newPassword !== confirmPassword) {
      setMessage(newPassword.length < 8 ? "كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف." : "تأكد من كلمة المرور القديمة وتطابق كلمة المرور الجديدة مع التأكيد.");
      setMessageType("error");
      return;
    }
    setPasswordBusy(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (verifyError) {
      setPasswordBusy(false);
      setMessage("كلمة المرور القديمة غير صحيحة.");
      setMessageType("error");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordBusy(false);
    if (error) {
      setMessage("تعذر تغيير كلمة المرور: " + error.message);
      setMessageType("error");
      return;
    }
    setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    setMessage("تم تغيير كلمة المرور بنجاح.");
    setMessageType("success");
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (isPreviewAuthDisabled) {
      setMessage("حفظ البيانات غير متاح في وضع المعاينة؛ هذه بيانات عرض فقط.");
      setMessageType("info");
      return;
    }
    if (!user) return;
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setMessage("اسم المستخدم مطلوب: من 3 إلى 20 حرفاً إنجليزياً أو أرقاماً أو _.");
      setMessageType("error");
      return;
    }

    setSaving(true);
    setMessage("");
    const { error } = await supabase.from("profiles").update({
      full_name: name.trim(),
      username: cleanUsername,
      phone: phone.trim() || null,
      avatar_url: avatarUrl || null
    }).eq("id", user.id);

    if (error) {
      setMessage(error.code === "23505"
        ? "اسم المستخدم محجوز بالفعل. اختر اسماً آخر."
        : `تعذر حفظ التغييرات: ${error.message}`);
      setMessageType("error");
      setSaving(false);
      return;
    }

    const { error: authUpdateError } = await supabase.auth.updateUser({
      data: { full_name: name.trim(), username: cleanUsername, avatar_url: avatarUrl || null }
    });
    setSaving(false);
    setMessage(authUpdateError
      ? "تم حفظ الملف الشخصي، لكن تعذر تحديث بيانات الاسم في الحساب."
      : "تم حفظ بياناتك بنجاح.");
    setMessageType(authUpdateError ? "error" : "success");
  }

  if (loading) return <main className="container page-shell"><div className="loading-panel">{t("جارٍ تحميل ملفك الشخصي...")}</div></main>;

  return (
    <main className="container page-shell profile-page">
      {isPreviewAuthDisabled ? <div className="card" role="status" style={{ marginTop: 12, border: "1px solid var(--gold)", textAlign: "center" }}><strong>وضع معاينة — بيانات تجريبية فقط</strong><p>المعلومات الظاهرة ليست بيانات حساب حقيقي. تعديل الملف ورفع الصور وتغيير كلمة المرور معطّل في هذه النسخة.</p></div> : null}
      <header className="app-header">
        <Link href="/" className="brand"><span className="brand-mark">DZ</span><span>DZ <b>REWARDS</b></span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
      </header>

      <section className="page-heading">
        <span className="eyebrow">{t("إدارة الحساب")}</span>
        <h1>{t("ملفي الشخصي")}</h1>
        <p>{t("تحكم في بياناتك وتأكد من معلومات حسابك.")}</p>
      </section>

      <section className="profile-summary card">
        <div className="profile-avatar">{avatarUrl ? <img src={avatarUrl} alt={t("الصورة الشخصية")} /> : (name || user?.email || "U").trim().charAt(0).toUpperCase()}</div>
        <div className="profile-summary-copy">
          <h2>{name || "مستخدم DZ Rewards"}</h2>
          <p dir="ltr">{user?.email}</p>
          <span className="account-status">{t("حساب مسجل")}</span>
        </div>
      </section>

      {!isPreviewAuthDisabled ? <section className="card account-id-card">
        <div>
          <span className="eyebrow">{t("المعرّف الفريد للحساب")}</span>
          <p className="account-id" dir="ltr">{user?.id}</p>
        </div>
        <button type="button" className="btn btn-outline copy-id-btn" onClick={copyId}>{copied ? t("تم النسخ ✓") : t("نسخ ID")}</button>
      </section> : null}

      <section className="card profile-form-card">
        <div className="section-heading">
          <h2>{t("المعلومات الشخصية")}</h2>
          <p>{t("اسم المستخدم فريد ولا يمكن أن يستخدمه حساب آخر.")}</p>
        </div>
        <div className="profile-photo-editor">
          <label htmlFor="profile-avatar-upload">{t("الصورة الشخصية")}</label>
          <input id="profile-avatar-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} disabled={uploadingAvatar || isPreviewAuthDisabled} />
          <small>{uploadingAvatar ? t("جارٍ رفع الصورة...") : t("JPG أو PNG أو WEBP · 3MB كحد أقصى")}</small>
        </div>
        <form className="profile-form" onSubmit={saveProfile}>
          <div className="auth-field">
            <label htmlFor="profile-name">{t("الاسم الكامل")}</label>
            <input id="profile-name" disabled={isPreviewAuthDisabled} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
          </div>
          <div className="auth-field">
            <label htmlFor="profile-username">{t("اسم المستخدم")}</label>
            <input id="profile-username" disabled={isPreviewAuthDisabled} value={username} onChange={(e) => setUsername(e.target.value.replace(/\\s/g, ""))} maxLength={20} minLength={3} pattern="[A-Za-z0-9_]{3,20}" placeholder="مثال: ahmed_23" required autoComplete="username" />
            <small>{t("3 إلى 20 حرفاً إنجليزياً أو أرقاماً أو _ فقط.")}</small>
          </div>
          <div className="auth-field">
            <label htmlFor="profile-phone">{t("رقم الهاتف")} <span>({t("اختياري")})</span></label>
            <input id="profile-phone" type="tel" disabled={isPreviewAuthDisabled} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder={t("أدخل رقم هاتفك")} />
          </div>
          <button className="btn profile-save-btn" type="submit" disabled={saving || isPreviewAuthDisabled}>{saving ? t("جارٍ الحفظ...") : t("حفظ التغييرات")}</button>
        </form>
        {message ? <p className={'form-message ' + messageType} role="status" aria-live="polite">{message}</p> : null}
      </section>
      {!isPreviewAuthDisabled ? <section className="card profile-form-card" style={{ marginTop: 20 }}>
        <div className="section-heading"><h2>أمان الحساب وتغيير كلمة المرور</h2><p>أدخل كلمة المرور الحالية ثم اختر كلمة مرور جديدة.</p></div>
        <form className="profile-form" onSubmit={changePassword}>
          <div className="auth-field"><label htmlFor="current-password">كلمة المرور القديمة</label><input id="current-password" type={showPasswords ? "text" : "password"} value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} autoComplete="current-password" required /></div>
          <div className="auth-field"><label htmlFor="new-password">كلمة المرور الجديدة</label><input id="new-password" type={showPasswords ? "text" : "password"} value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} autoComplete="new-password" required /></div>
          <div className="auth-field"><label htmlFor="confirm-new-password">تأكيد كلمة المرور الجديدة</label><input id="confirm-new-password" type={showPasswords ? "text" : "password"} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={8} autoComplete="new-password" required /></div>
          <button type="button" className="btn btn-outline" onClick={()=>setShowPasswords(v=>!v)}>{showPasswords ? "إخفاء كلمات المرور" : "إظهار كلمات المرور"}</button>
          <button className="btn profile-save-btn" type="submit" disabled={passwordBusy}>{passwordBusy ? "جارٍ تغيير كلمة المرور..." : "تغيير كلمة المرور"}</button>
        </form>
      </section> : <section className="card" style={{ marginTop: 20 }}><h2>أمان الحساب</h2><p>خيارات كلمة المرور مخفية في وضع المعاينة لحماية بيانات الحسابات.</p></section>}
    </main>
  );
}
