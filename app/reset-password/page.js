"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ResetPasswordPage() {
  const { t } = useLocale();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
            <input id="reset-password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={6} autoComplete="new-password" />
          </div>
          <div className="auth-field">
            <label htmlFor="reset-confirm">{t("تأكيد كلمة المرور")}</label>
            <input id="reset-confirm" type={showPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={6} autoComplete="new-password" />
          </div>
          <button className="auth-password-toggle reset-toggle" type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}</button>
          <button className="btn" type="submit" disabled={loading}>{loading ? t("جارٍ التحديث...") : t("حفظ كلمة المرور الجديدة")}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="form-message">{message}</p>}
        <p style={{ marginTop: "20px" }}><a href="/login">{t("العودة إلى تسجيل الدخول")}</a></p>
      </div>
    </main>
  );
}
