"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function RegisterPage() {
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [registrationSettings, setRegistrationSettings] = useState({ birth_date:{visible:true,required:false}, wilaya:{visible:true,required:false}, phone:{visible:true,required:false} });
  const [birthDate, setBirthDate] = useState("");
  const [wilaya, setWilaya] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => { let active = true; supabase.rpc("get_dz_registration_settings").then(({data}) => { if(active && data) setRegistrationSettings(prev => ({...prev,...data})); }); return () => { active = false; }; }, []);

  async function handleRegister(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const fields = registrationSettings;
    if (fields.birth_date?.visible && fields.birth_date?.required && !birthDate) { setLoading(false); setMessage(t("يرجى إدخال تاريخ الميلاد.")); return; }
    if (fields.wilaya?.visible && fields.wilaya?.required && !wilaya) { setLoading(false); setMessage(t("يرجى اختيار ولاية الإقامة.")); return; }
    const normalizedPhone = phone.replace(/[\s()-]/g, "");
    if (fields.phone?.visible && fields.phone?.required && !normalizedPhone) { setLoading(false); setMessage(t("يرجى إدخال رقم الهاتف.")); return; }
    if (fields.phone?.visible && normalizedPhone && !/^(?:\+213|0)(?:[5-7]\d{8})$/.test(normalizedPhone)) { setLoading(false); setMessage(t("رقم الهاتف الجزائري غير صحيح.")); return; }

    if (password !== confirmPassword) {
      setLoading(false);
      setMessage(t("كلمتا المرور غير متطابقتين."));
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setLoading(false);
      setMessage(t("اسم المستخدم يجب أن يكون من 3 إلى 20 حرفاً، ويحتوي على أحرف إنجليزية أو أرقام أو _ فقط."));
      return;
    }

    const { data: available, error: checkError } = await supabase.rpc(
      "is_username_available",
      { input_username: cleanUsername }
    );

    if (checkError) {
      setLoading(false);
      setMessage(t("تعذر التحقق من اسم المستخدم. تأكد من تطبيق تحديث قاعدة البيانات ثم أعد المحاولة."));
      return;
    }
    if (!available) {
      setLoading(false);
      setMessage(t("اسم المستخدم محجوز. اختر اسماً آخر."));
      return;
    }

    const queryReferral = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("ref") || ""
      : "";
    const chosenReferral = referralCode.trim() || queryReferral.trim() || null;

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          username: cleanUsername,
          referral_code: chosenReferral,
          birth_date: fields.birth_date?.visible ? (birthDate || null) : null,
          wilaya: fields.wilaya?.visible ? (wilaya || null) : null,
          phone: fields.phone?.visible ? (normalizedPhone ? (normalizedPhone.startsWith("+213") ? normalizedPhone : "+213" + normalizedPhone.slice(1)) : null) : null
        },
        emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/login` : undefined
      }
    });

    setLoading(false);

    if (error) {
      setMessage(error.message.toLowerCase().includes("duplicate") || error.message.toLowerCase().includes("unique")
        ? t("اسم المستخدم حُجز للتو. اختر اسماً آخر.")
        : t("تعذر إنشاء الحساب: ") + error.message);
      return;
    }

    if (data.session) {
      setMessage(t("تم إنشاء حسابك بنجاح!"));
    } else {
      setMessage(t("تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد."));
    }
  }

  return (
    <main className="container auth-page register-page" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("إنشاء حساب جديد")}</h1>
        <p>{t("انضم إلى DZ Rewards وابدأ رحلتك.")}</p>

        <form className="auth-form" onSubmit={handleRegister}>
          <div className="auth-field">
            <label htmlFor="register-name">{t("الاسم الكامل")}</label>
            <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("أدخل اسمك")} required maxLength={80} autoComplete="name" />
          </div>

          <div className="auth-field">
            <label htmlFor="register-username">{t("اسم المستخدم")}</label>
            <input id="register-username" type="text" value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))} placeholder="ahmed_23" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoComplete="username" />
            <small>{t("3 إلى 20 حرفاً: الإنجليزية والأرقام والشرطة السفلية فقط. لا يمكن تكراره.")}</small>
          </div>

          <div className="auth-field">
            <label htmlFor="register-email">{t("البريد الإلكتروني")}</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" required autoComplete="email" />
          </div>

          <div className="auth-field">
            <label htmlFor="register-password">{t("كلمة المرور")}</label>
            <div className="auth-password-wrap">
              <input id="register-password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("6 أحرف على الأقل")} minLength={6} required autoComplete="new-password" />
              <button className="auth-password-toggle" type="button" aria-label={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} title={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} onClick={() => setShowPassword(v => !v)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#e0bd68" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="#e0bd68" stroke="#e0bd68"/>{!showPassword && <path d="m3 3 18 18" stroke="#e0bd68" strokeWidth="2.2"/>}</svg></button>
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="register-confirm-password">{t("تأكيد كلمة المرور")}</label>
            <div className="auth-password-wrap">
              <input id="register-confirm-password" type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t("أعد كتابة كلمة المرور")} minLength={6} required autoComplete="new-password" />
              <button className="auth-password-toggle" type="button" aria-label={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} title={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} onClick={() => setShowConfirmPassword(v => !v)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#e0bd68" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="#e0bd68" stroke="#e0bd68"/>{!showConfirmPassword && <path d="m3 3 18 18" stroke="#e0bd68" strokeWidth="2.2"/>}</svg></button>
            </div>
          </div>

          {registrationSettings.birth_date?.visible !== false && <div className="auth-field"><label htmlFor="register-birth-date">{t("تاريخ الميلاد")} {registrationSettings.birth_date?.required && <span>*</span>}</label><input id="register-birth-date" type="date" value={birthDate} onChange={e=>setBirthDate(e.target.value)} required={registrationSettings.birth_date?.required===true} max={new Date().toISOString().slice(0,10)} autoComplete="bday"/></div>}
          {registrationSettings.wilaya?.visible !== false && <div className="auth-field"><label htmlFor="register-wilaya">{t("ولاية الإقامة")} {registrationSettings.wilaya?.required && <span>*</span>}</label><select id="register-wilaya" value={wilaya} onChange={e=>setWilaya(e.target.value)} required={registrationSettings.wilaya?.required===true}><option value="">{t("اختر ولايتك")}</option><option value="أدرار">01 - أدرار</option><option value="الشلف">02 - الشلف</option><option value="الأغواط">03 - الأغواط</option><option value="أم البواقي">04 - أم البواقي</option><option value="باتنة">05 - باتنة</option><option value="بجاية">06 - بجاية</option><option value="بسكرة">07 - بسكرة</option><option value="بشار">08 - بشار</option><option value="البليدة">09 - البليدة</option><option value="البويرة">10 - البويرة</option><option value="تمنراست">11 - تمنراست</option><option value="تبسة">12 - تبسة</option><option value="تلمسان">13 - تلمسان</option><option value="تيارت">14 - تيارت</option><option value="تيزي وزو">15 - تيزي وزو</option><option value="الجزائر">16 - الجزائر</option><option value="الجلفة">17 - الجلفة</option><option value="جيجل">18 - جيجل</option><option value="سطيف">19 - سطيف</option><option value="سعيدة">20 - سعيدة</option><option value="سكيكدة">21 - سكيكدة</option><option value="سيدي بلعباس">22 - سيدي بلعباس</option><option value="عنابة">23 - عنابة</option><option value="قالمة">24 - قالمة</option><option value="قسنطينة">25 - قسنطينة</option><option value="المدية">26 - المدية</option><option value="مستغانم">27 - مستغانم</option><option value="المسيلة">28 - المسيلة</option><option value="معسكر">29 - معسكر</option><option value="ورقلة">30 - ورقلة</option><option value="وهران">31 - وهران</option><option value="البيض">32 - البيض</option><option value="إليزي">33 - إليزي</option><option value="برج بوعريريج">34 - برج بوعريريج</option><option value="بومرداس">35 - بومرداس</option><option value="الطارف">36 - الطارف</option><option value="تندوف">37 - تندوف</option><option value="تيسمسيلت">38 - تيسمسيلت</option><option value="الوادي">39 - الوادي</option><option value="خنشلة">40 - خنشلة</option><option value="سوق أهراس">41 - سوق أهراس</option><option value="تيبازة">42 - تيبازة</option><option value="ميلة">43 - ميلة</option><option value="عين الدفلى">44 - عين الدفلى</option><option value="النعامة">45 - النعامة</option><option value="عين تموشنت">46 - عين تموشنت</option><option value="غرداية">47 - غرداية</option><option value="غليزان">48 - غليزان</option><option value="تيميمون">49 - تيميمون</option><option value="برج باجي مختار">50 - برج باجي مختار</option><option value="أولاد جلال">51 - أولاد جلال</option><option value="بني عباس">52 - بني عباس</option><option value="عين صالح">53 - عين صالح</option><option value="عين قزام">54 - عين قزام</option><option value="تقرت">55 - تقرت</option><option value="جانت">56 - جانت</option><option value="المغير">57 - المغير</option><option value="المنيعة">58 - المنيعة</option></select></div>}
          {registrationSettings.phone?.visible !== false && <div className="auth-field"><label htmlFor="register-phone">{t("رقم الهاتف")} {registrationSettings.phone?.required && <span>*</span>}</label><div style={{display:"flex",gap:8,alignItems:"center"}}><span dir="ltr" style={{padding:"12px",border:"1px solid var(--border)",borderRadius:10}}>+213</span><input id="register-phone" type="tel" inputMode="tel" dir="ltr" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="05XXXXXXXX" required={registrationSettings.phone?.required===true} autoComplete="tel-national"/></div><small>{t("أدخل رقمك بصيغة 05 أو 06 أو 07.")}</small></div>}

          <div className="auth-field">
            <label htmlFor="register-referral">{t("كود الإحالة")} <span>({t("اختياري")})</span></label>
            <input id="register-referral" type="text" value={referralCode} onChange={(e) => setReferralCode(e.target.value.trim())} placeholder={t("أدخل كود الإحالة إن وجد")} autoComplete="off" />
            <small>{t("إذا دخلت من رابط دعوة، سيُستخدم الكود الموجود في الرابط تلقائياً عند ترك هذا الحقل فارغاً.")}</small>
          </div>

          <button className="btn" type="submit" disabled={loading} style={{ width: "100%", marginTop: "20px" }}>
            {loading ? t("جارٍ إنشاء الحساب...") : t("إنشاء الحساب")}
          </button>
        </form>

        {message && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>{t("لديك حساب بالفعل؟")} <a href="/login">{t("تسجيل الدخول")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
