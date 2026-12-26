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
      setMessage(t("تعذر تسجيل الدخول: ") + error.message);
      return;
    }
    if (data.user) window.location.href = "/";
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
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
            <div style={{ display: "flex", gap: 8 }}>
              <input style={{ flex: 1, minWidth: 0 }} id="login-password"
                type={showPassword ? "text" : "password"} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder={t("أدخل كلمة المرور")}
                required autoComplete="current-password" />
              <button className="btn btn-outline" type="button" onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? t("إخفاء") : t("إظهار")}
              </button>
            </div>
          </div>
          <button className="btn" type="submit" disabled={loading}
            style={{ width: "100%", marginTop: "16px" }}>
            {loading ? t("جارٍ تسجيل الدخول...") : t("تسجيل الدخول")}
          </button>
        </form>
        {message && <p role="status" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>{t("ليس لديك حساب؟")} <a href="/register">{t("إنشاء حساب")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
