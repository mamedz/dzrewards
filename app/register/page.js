"use client";

import { useEffect, useState } from "react";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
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

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code) setReferralCode(code.toUpperCase().replace(/\s/g, ""));
  }, []);

  async function handleRegister(e) {
    e.preventDefault();
    if (isPreviewAuthDisabled) {
      setMessage(t("إنشاء الحساب غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط."));
      return;
    }
    setMessage("");
    if (password !== confirmPassword) {
      setMessage(t("كلمتا المرور غير متطابقتين."));
      return;
    }
    setLoading(true);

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

    const cleanReferral = referralCode.trim().toUpperCase();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          username: cleanUsername,
          referral_code: cleanReferral || null
        },
        emailRedirectTo: new URL("/login", window.location.origin).toString()
      }
    });

    setLoading(false);

    if (error) {
      const duplicate = error.message.toLowerCase().includes("duplicate") ||
        error.message.toLowerCase().includes("unique");
      setMessage(duplicate
        ? t("اسم المستخدم حُجز للتو. اختر اسماً آخر.")
        : t("تعذر إنشاء الحساب: ") + error.message);
      return;
    }

    setMessage(data.session
      ? t("تم إنشاء حسابك بنجاح!")
      : t("تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد."));
  }

  return (
    <main className="container auth-showcase" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("إنشاء حساب جديد")}</h1>
        <p>{t("انضم إلى DZ Rewards وابدأ رحلتك.")}</p>
        <form className="auth-form" onSubmit={handleRegister}>
          <div className="auth-field">
            <label htmlFor="register-name">{t("الاسم الكامل")}</label>
            <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)}
              placeholder={t("أدخل اسمك")} required maxLength={80} autoComplete="name" />
          </div>
          <div className="auth-field">
            <label htmlFor="register-username">{t("اسم المستخدم")}</label>
            <input id="register-username" type="text" value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="ahmed_23" required minLength={3} maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}" autoComplete="username" />
            <small>{t("3 إلى 20 حرفاً: الإنجليزية والأرقام والشرطة السفلية فقط. لا يمكن تكراره.")}</small>
          </div>
          <div className="auth-field">
            <label htmlFor="register-email">{t("البريد الإلكتروني")}</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com" required autoComplete="email" />
          </div>
          <div className="auth-field">
            <label htmlFor="register-password">{t("كلمة المرور")}</label>
            <div className="auth-password-row">
              <input id="register-password" type={showPassword ? "text" : "password"} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder={t("8 أحرف على الأقل")}
                minLength={8} required autoComplete="new-password" />
              <button className="password-toggle" type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}
                title={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {showPassword ? (
                    <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1" /><path d="M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c.5 1.2 1.5 2.7 3.2 3.9A10.4 10.4 0 0012 18c1 0 2-.2 2.9-.5" /></>
                  ) : (
                    <><path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>
                  )}
                </svg>
              </button>
            </div>
          </div>
          <div className="auth-field">
            <label htmlFor="register-confirm-password">{t("تأكيد كلمة المرور")}</label>
            <div className="auth-password-row">
              <input id="register-confirm-password" type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("أعد إدخال كلمة المرور")} minLength={8} required
                autoComplete="new-password" />
              <button className="password-toggle" type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}
                title={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {showConfirmPassword ? (
                    <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1" /><path d="M6.2 6.2C3.9 7.6 2.8 9.7 2.5 12c.5 1.2 1.5 2.7 3.2 3.9A10.4 10.4 0 0012 18c1 0 2-.2 2.9-.5" /></>
                  ) : (
                    <><path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>
                  )}
                </svg>
              </button>
            </div>
          </div>
          <div className="auth-field">
            <label htmlFor="register-referral">{t("رمز الإحالة")} <span>({t("اختياري")})</span></label>
            <input id="register-referral" type="text" value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
              maxLength={32} placeholder={t("أدخل رمز الإحالة إن وجد")} autoComplete="off" />
          </div>
          <button className="btn" type="submit" disabled={loading || isPreviewAuthDisabled}
            style={{ width: "100%", marginTop: "20px" }}>
            {loading ? t("جارٍ إنشاء الحساب...") : t("إنشاء الحساب")}
          </button>
        </form>
        {isPreviewAuthDisabled && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{t("إنشاء الحساب غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط.")}</p>}
        {message && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>{t("لديك حساب بالفعل؟")} <a href="/login">{t("تسجيل الدخول")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
