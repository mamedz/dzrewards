"use client";

import { useState } from "react";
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
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleRegister(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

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
          referral_code: chosenReferral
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
