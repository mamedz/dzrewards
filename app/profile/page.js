"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ProfilePage() {
  const router = useRouter();
  const { t } = useLocale();
  const [user, setUser] = useState(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [wilaya, setWilaya] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [copied, setCopied] = useState(false);
  const isOwner = user?.id === "759cc57e-4808-4513-9bbe-7d3772cd03a3";

  useEffect(() => {
    let active = true;
    async function loadProfile() {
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
        .select("username, full_name, phone, birth_date, wilaya, avatar_url")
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
        setBirthDate(data.birth_date || "");
        setWilaya(data.wilaya || "");
        setAvatarUrl(data.avatar_url || currentUser.user_metadata?.avatar_url || "");
      } else {
        // Create the missing profile row for accounts registered before profile provisioning.
        const { error: createError } = await supabase.from("profiles").upsert({
          id: currentUser.id,
          username: currentUser.user_metadata?.username || null,
          full_name: currentUser.user_metadata?.full_name || null,
          phone: currentUser.user_metadata?.phone || null,
          birth_date: currentUser.user_metadata?.birth_date || null,
          wilaya: currentUser.user_metadata?.wilaya || null,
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
      setMessage("تعذر رفع الصورة. تأكد من تطبيق تحديث قاعدة البيانات.");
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

  async function saveProfile(event) {
    event.preventDefault();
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
      birth_date: birthDate || null,
      wilaya: wilaya || null,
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
      data: { full_name: name.trim(), username: cleanUsername, phone: phone.trim() || null, birth_date: birthDate || null, wilaya: wilaya || null, avatar_url: avatarUrl || null }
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
      <header className="app-header">
        <Link href="/" className="brand"><span className="brand-mark">DZ</span><span>DZ <b>REWARDS</b></span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
      </header>

      <section className="page-heading">
        <span className="eyebrow">{t("إدارة الحساب")}</span>
        <h1>{t("ملفي الشخصي")}</h1>
        <p>{t("تحكم في بياناتك وتأكد من معلومات حسابك.")}</p>
      </section>

      <section className={`profile-summary card ${isOwner ? "owner-profile-summary" : ""}`}>
        <div className={`profile-avatar ${isOwner ? "owner-profile-avatar" : ""}`}>{avatarUrl ? <img src={avatarUrl} alt={t("الصورة الشخصية")} /> : (name || user?.email || "U").trim().charAt(0).toUpperCase()}</div>
        <div className="profile-summary-copy">
          <h2>{name || "مستخدم DZ Rewards"} {isOwner ? <span className="owner-crown-badge">✦ OWNER</span> : null}</h2>
          <p dir="ltr">{user?.email}</p>
          <span className={`account-status ${isOwner ? "owner-account-status" : ""}`}>{isOwner ? "مالك المنصة الرسمي" : t("حساب مسجل")}</span>
        </div>
      </section>

      <section className="card account-id-card">
        <div>
          <span className="eyebrow">{t("المعرّف الفريد للحساب")}</span>
          <p className="account-id" dir="ltr">{user?.id}</p>
        </div>
        <button type="button" className="btn btn-outline copy-id-btn" onClick={copyId}>{copied ? t("تم النسخ ✓") : t("نسخ ID")}</button>
      </section>

      <section className="card profile-form-card">
        <div className="section-heading">
          <h2>{t("المعلومات الشخصية")}</h2>
          <p>{t("اسم المستخدم فريد ولا يمكن أن يستخدمه حساب آخر.")}</p>
        </div>
        <div className="profile-photo-editor">
          <label htmlFor="profile-avatar-upload">{t("الصورة الشخصية")}</label>
          <input id="profile-avatar-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} disabled={uploadingAvatar} />
          <small>{uploadingAvatar ? t("جارٍ رفع الصورة...") : t("JPG أو PNG أو WEBP · 3MB كحد أقصى")}</small>
        </div>
        <form className="profile-form" onSubmit={saveProfile}>
          <div className="auth-field">
            <label htmlFor="profile-name">{t("الاسم الكامل")}</label>
            <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
          </div>
          <div className="auth-field">
            <label htmlFor="profile-username">{t("اسم المستخدم")}</label>
            <input id="profile-username" value={username} onChange={(e) => setUsername(e.target.value.replace(/\\s/g, ""))} maxLength={20} minLength={3} pattern="[A-Za-z0-9_]{3,20}" placeholder="مثال: ahmed_23" required autoComplete="username" />
            <small>{t("3 إلى 20 حرفاً إنجليزياً أو أرقاماً أو _ فقط.")}</small>
          </div>
          <div className="auth-field">
            <label htmlFor="profile-phone">{t("رقم الهاتف")} <span>({t("اختياري")})</span></label>
            <input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder={t("أدخل رقم هاتفك")} />
          </div>
          <div className="auth-field"><label htmlFor="profile-birth-date">{t("تاريخ الميلاد")}</label><input id="profile-birth-date" type="date" value={birthDate} onChange={e=>setBirthDate(e.target.value)} max={new Date().toISOString().slice(0,10)}/></div>
          <div className="auth-field"><label htmlFor="profile-wilaya">{t("ولاية الإقامة")}</label><select id="profile-wilaya" value={wilaya} onChange={e=>setWilaya(e.target.value)}><option value="">{t("اختر ولايتك")}</option><option value="أدرار">01 - أدرار</option><option value="الشلف">02 - الشلف</option><option value="الأغواط">03 - الأغواط</option><option value="أم البواقي">04 - أم البواقي</option><option value="باتنة">05 - باتنة</option><option value="بجاية">06 - بجاية</option><option value="بسكرة">07 - بسكرة</option><option value="بشار">08 - بشار</option><option value="البليدة">09 - البليدة</option><option value="البويرة">10 - البويرة</option><option value="تمنراست">11 - تمنراست</option><option value="تبسة">12 - تبسة</option><option value="تلمسان">13 - تلمسان</option><option value="تيارت">14 - تيارت</option><option value="تيزي وزو">15 - تيزي وزو</option><option value="الجزائر">16 - الجزائر</option><option value="الجلفة">17 - الجلفة</option><option value="جيجل">18 - جيجل</option><option value="سطيف">19 - سطيف</option><option value="سعيدة">20 - سعيدة</option><option value="سكيكدة">21 - سكيكدة</option><option value="سيدي بلعباس">22 - سيدي بلعباس</option><option value="عنابة">23 - عنابة</option><option value="قالمة">24 - قالمة</option><option value="قسنطينة">25 - قسنطينة</option><option value="المدية">26 - المدية</option><option value="مستغانم">27 - مستغانم</option><option value="المسيلة">28 - المسيلة</option><option value="معسكر">29 - معسكر</option><option value="ورقلة">30 - ورقلة</option><option value="وهران">31 - وهران</option><option value="البيض">32 - البيض</option><option value="إليزي">33 - إليزي</option><option value="برج بوعريريج">34 - برج بوعريريج</option><option value="بومرداس">35 - بومرداس</option><option value="الطارف">36 - الطارف</option><option value="تندوف">37 - تندوف</option><option value="تيسمسيلت">38 - تيسمسيلت</option><option value="الوادي">39 - الوادي</option><option value="خنشلة">40 - خنشلة</option><option value="سوق أهراس">41 - سوق أهراس</option><option value="تيبازة">42 - تيبازة</option><option value="ميلة">43 - ميلة</option><option value="عين الدفلى">44 - عين الدفلى</option><option value="النعامة">45 - النعامة</option><option value="عين تموشنت">46 - عين تموشنت</option><option value="غرداية">47 - غرداية</option><option value="غليزان">48 - غليزان</option><option value="تيميمون">49 - تيميمون</option><option value="برج باجي مختار">50 - برج باجي مختار</option><option value="أولاد جلال">51 - أولاد جلال</option><option value="بني عباس">52 - بني عباس</option><option value="عين صالح">53 - عين صالح</option><option value="عين قزام">54 - عين قزام</option><option value="تقرت">55 - تقرت</option><option value="جانت">56 - جانت</option><option value="المغير">57 - المغير</option><option value="المنيعة">58 - المنيعة</option></select></div>
          <button className="btn profile-save-btn" type="submit" disabled={saving}>{saving ? t("جارٍ الحفظ...") : t("حفظ التغييرات")}</button>
        </form>
        {message ? <p className={`form-message ${messageType}`} role="status" aria-live="polite">{message}</p> : null}
      </section>
    </main>
  );
}
