"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleRegister(e) {
    e.preventDefault();
    setMessage("");

    if (password !== confirmPassword) {
      setMessage("كلمتا المرور غير متطابقتين.");
      return;
    }

    if (password.length < 6) {
      setMessage("يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          ...(referralCode.trim()
            ? { referral_code: referralCode.trim() }
            : {}),
        },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });

    setLoading(false);

    if (error) {
      setMessage("تعذر إنشاء الحساب: " + error.message);
      return;
    }

    if (data.session) {
      setMessage("تم إنشاء حسابك بنجاح!");
    } else {
      setMessage("تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد.");
    }
  }

  return (
    <main className="container auth-showcase" style={{ paddingTop: "60px", maxWidth: "540px" }}>
      <div className="card auth-card">
        <h1>إنشاء حساب جديد</h1>
        <p>انضم إلى DZ Rewards وابدأ رحلتك.</p>

        <form className="auth-form" onSubmit={handleRegister}>
          <div className="auth-field">
            <label htmlFor="register-name">الاسم</label>
            <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="أدخل اسمك" autoComplete="name" required />
          </div>

          <div className="auth-field">
            <label htmlFor="register-email">البريد الإلكتروني</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" autoComplete="email" required />
          </div>

          <div className="auth-field">
            <label htmlFor="register-referral">كود الإحالة <span>(اختياري)</span></label>
            <input id="register-referral" type="text" value={referralCode} onChange={(e) => setReferralCode(e.target.value)} placeholder="أدخل كود الإحالة إن وجد" autoComplete="off" />
          </div>

          <div className="auth-field">
            <label htmlFor="register-password">كلمة المرور</label>
            <div className="auth-password-row">
              <input id="register-password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="6 أحرف على الأقل" minLength={6} autoComplete="new-password" required />
              <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>
                {showPassword ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.7 2.8 9.8 2.5 12c.7 1.8 2.5 4.1 5.5 5.3a10.5 10.5 0 004 .7"/></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg>
                )}
              </button>
            </div>
            <small>استخدم 6 أحرف على الأقل.</small>
          </div>

          <div className="auth-field">
            <label htmlFor="register-confirm-password">تأكيد كلمة المرور</label>
            <div className="auth-password-row">
              <input id="register-confirm-password" type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="أعد كتابة كلمة المرور" autoComplete="new-password" required />
              <button className="password-toggle" type="button" onClick={() => setShowConfirmPassword((value) => !value)} aria-label={showConfirmPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} title={showConfirmPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>
                {showConfirmPassword ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.7 2.8 9.8 2.5 12c.7 1.8 2.5 4.1 5.5 5.3a10.5 10.5 0 004 .7"/></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg>
                )}
              </button>
            </div>
          </div>

          <button className="btn" type="submit" disabled={loading} style={{ width: "100%", marginTop: "12px" }}>
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </button>
        </form>

        {message && <p role="status" style={{ marginTop: "20px" }}>{message}</p>}

        <p style={{ marginTop: "20px" }}>لديك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a></p>
        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
