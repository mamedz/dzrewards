"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function ForgotPasswordPage() {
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
      ? "تعذر إرسال رابط الاستعادة: " + error.message
      : "إذا كان البريد مسجلاً، فستصلك رسالة تحتوي على رابط إعادة تعيين كلمة المرور. تحقق من البريد الوارد والرسائل غير المرغوب فيها.");
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>استعادة كلمة المرور</h1>
        <p>أدخل بريدك الإلكتروني لإرسال رابط آمن لإعادة تعيين كلمة المرور.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="forgot-email">البريد الإلكتروني</label>
            <input id="forgot-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder="example@email.com" />
          </div>
          <button className="btn" type="submit" disabled={loading}>{loading ? "جارٍ الإرسال..." : "إرسال رابط الاستعادة"}</button>
        </form>
        {message && <p role="status" aria-live="polite" className="form-message">{message}</p>}
        <p style={{ marginTop: "20px" }}><a href="/login">العودة إلى تسجيل الدخول</a></p>
      </div>
    </main>
  );
}
