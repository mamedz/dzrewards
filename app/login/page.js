"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function LoginPage() {
  const { t } = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    setLoading(false);

    if (error) {
      setMessage("تعذر تسجيل الدخول: " + error.message);
      return;
    }

    if (data.user) window.location.href = "/dashboard";
  }

  return (
    <main className="container auth-page login-page" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("تسجيل الدخول")}</h1>
        <p>{t("مرحباً بعودتك إلى DZ Rewards")}</p>

        <form className="auth-form" onSubmit={handleLogin}>
          <div className="auth-field">
            <label htmlFor="login-email">{t("البريد الإلكتروني")}</label>
            <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" required autoComplete="email" />
          </div>
          <div className="auth-field">
            <label htmlFor="login-password">{t("كلمة المرور")}</label>
            <div className="auth-password-wrap">
              <input id="login-password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("أدخل كلمة المرور")} required autoComplete="current-password" />
              <button className="auth-password-toggle" type="button" aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} onClick={() => setShowPassword(v => !v)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#e0bd68" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="#e0bd68" stroke="#e0bd68"/>{!showPassword && <path d="m3 3 18 18" stroke="#e0bd68" strokeWidth="2.2"/>}</svg></button>
            </div>
          </div>
          <div className="auth-forgot-link"><a href="/forgot-password">نسيت كلمة المرور؟</a></div>
          <button className="btn" type="submit" disabled={loading} style={{ width: "100%", marginTop: "16px" }}>
            {loading ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
          </button>
        </form>

        {message && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>{t("ليس لديك حساب؟")} <a href="/register">{t("إنشاء حساب")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
