"use client";

import { useState } from "react";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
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
    if (isPreviewAuthDisabled) {
      setMessage(t("تسجيل الدخول غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط."));
      return;
    }
    setLoading(true);
    setMessage("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    setLoading(false);
    if (error) {
      setMessage(t("تعذر تسجيل الدخول: ") + error.message);
      return;
    }
    if (data.user) window.location.href = "/";
  }

  return (
    <main className="container auth-showcase" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("تسجيل الدخول")}</h1>
        <p>{t("مرحباً بعودتك إلى DZ Rewards")}</p>
        <form className="auth-form" onSubmit={handleLogin}>
          <div className="auth-field">
            <label htmlFor="login-email">{t("البريد الإلكتروني")}</label>
            <input id="login-email" type="email" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com"
              required autoComplete="email" />
          </div>
          <div className="auth-field">
            <label htmlFor="login-password">{t("كلمة المرور")}</label>
            <div className="auth-password-row">
              <input id="login-password" type={showPassword ? "text" : "password"} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder={t("أدخل كلمة المرور")}
                required autoComplete="current-password" />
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
          <button className="btn" type="submit" disabled={loading || isPreviewAuthDisabled}
            style={{ width: "100%", marginTop: "16px" }}>
            {loading ? t("جارٍ تسجيل الدخول...") : t("تسجيل الدخول")}
          </button>
        </form>
        {isPreviewAuthDisabled && <p role="status" style={{ marginTop: "20px" }}>{t("تسجيل الدخول غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط.")}</p>}
        {message && <p role="status" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "12px" }}><a href="/forgot-password">هل نسيت كلمة المرور؟</a></p>
        <p style={{ marginTop: "20px" }}>{t("ليس لديك حساب؟")} <a href="/register">{t("إنشاء حساب")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
