"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function LoginPage() {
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
      password,
    });

    setLoading(false);

    if (error) {
      setMessage("تعذر تسجيل الدخول: " + error.message);
      return;
    }

    if (data.user) window.location.href = "/dashboard";
  }

  return (
    <main className="container auth-showcase" style={{ paddingTop: "60px", maxWidth: "540px" }}>
      <div className="card auth-card">
        <h1>تسجيل الدخول</h1>
        <p>مرحباً بعودتك إلى DZ Rewards</p>

        <form className="auth-form" onSubmit={handleLogin}>
          <div className="auth-field">
            <label htmlFor="login-email">البريد الإلكتروني</label>
            <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" autoComplete="email" required />
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">كلمة المرور</label>
            <div className="auth-password-row">
              <input id="login-password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="أدخل كلمة المرور" autoComplete="current-password" required />
              <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>
                {showPassword ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.9 7.7 2.8 9.8 2.5 12c.7 1.8 2.5 4.1 5.5 5.3a10.5 10.5 0 004 .7"/></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg>
                )}
              </button>
            </div>
          </div>

          <button className="btn" type="submit" disabled={loading} style={{ width: "100%", marginTop: "12px" }}>
            {loading ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
          </button>
        </form>

        {message && <p role="status" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>ليس لديك حساب؟ <a href="/register">إنشاء حساب</a></p>
        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
