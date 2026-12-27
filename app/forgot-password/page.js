"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ForgotPasswordPage() {
  const { t } = useLocale();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const redirectTo = typeof window !== "undefined"
      ? `${window.location.origin}/reset-password`
      : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setLoading(false);
    setMessage(error
      ? t("تعذر إرسال رابط الاستعادة: ") + error.message
      : t("إذا كان البريد مسجلاً، فستصلك رسالة تحتوي على رابط إعادة تعيين كلمة المرور. تحقق من البريد الوارد والرسائل غير المرغوب فيها."));
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("استعادة كلمة المرور")}</h1>
        <p>{t("أدخل بريدك الإلكتروني لإرسال رابط آمن لإعادة تعيين كلمة المرور.")}</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="forgot-email">{t("البريد الإلكتروني")}</label>
            <input id="forgot-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder="example@email.com" />
          </div>
          <button className="btn" type="submit" disabled={loading}>{loading ? t("جارٍ الإرسال...") : t("إرسال رابط الاستعادة")}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="form-message">{message}</p>}
        <p style={{ marginTop: "20px" }}><a href="/login">{t("العودة إلى تسجيل الدخول")}</a></p>
      </div>
    </main>
  );
}
