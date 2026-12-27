"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ResetPasswordPage() {
  const { t } = useLocale();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    if (password.length < 6) {
      setMessage(t("كلمة المرور يجب أن تتكون من 6 أحرف على الأقل."));
      return;
    }
    if (password !== confirmPassword) {
      setMessage(t("كلمتا المرور غير متطابقتين."));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    setMessage(error
      ? t("تعذر تحديث كلمة المرور. افتح رابط الاستعادة الأحدث من بريدك الإلكتروني ثم حاول مجدداً.")
      : t("تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول."));
    if (!error) {
      setPassword("");
      setConfirmPassword("");
    }
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("تعيين كلمة مرور جديدة")}</h1>
        <p>{t("اختر كلمة مرور جديدة لحسابك.")}</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="reset-password">{t("كلمة المرور الجديدة")}</label>
            <div className="auth-password-wrap"><input id="reset-password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={6} autoComplete="new-password" /><button className="auth-password-toggle" type="button" aria-label={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} title={showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} onClick={() => setShowPassword(v => !v)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#e0bd68" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="#e0bd68" stroke="#e0bd68"/>{!showPassword && <path d="m3 3 18 18" stroke="#e0bd68" strokeWidth="2.2"/>}</svg></button></div>
          </div>
          <div className="auth-field">
            <label htmlFor="reset-confirm">{t("تأكيد كلمة المرور")}</label>
            <div className="auth-password-wrap"><input id="reset-confirm" type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={6} autoComplete="new-password" /><button className="auth-password-toggle" type="button" aria-label={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} title={showConfirmPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")} onClick={() => setShowConfirmPassword(v => !v)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#e0bd68" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="#e0bd68" stroke="#e0bd68"/>{!showConfirmPassword && <path d="m3 3 18 18" stroke="#e0bd68" strokeWidth="2.2"/>}</svg></button></div>
          </div>
          
          <button className="btn" type="submit" disabled={loading}>{loading ? t("جارٍ التحديث...") : t("حفظ كلمة المرور الجديدة")}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="form-message">{message}</p>}
        <p style={{ marginTop: "20px" }}><a href="/login">{t("العودة إلى تسجيل الدخول")}</a></p>
      </div>
    </main>
  );
}
