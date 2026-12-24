
"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleRegister(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          referral_code: typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("ref") || null) : null
        },
        emailRedirectTo:
          "https://affro.store/login"
      }
    });

    setLoading(false);

    if (error) {
      setMessage("تعذر إنشاء الحساب: " + error.message);
      return;
    }

    if (data.session) {
      setMessage("تم إنشاء حسابك بنجاح!");
    } else {
      setMessage(
        "تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد."
      );
    }
  }

  return (
    <main
      className="container"
      style={{ paddingTop: "60px", maxWidth: "500px" }}
    >
      <div className="card">
        <h1>إنشاء حساب جديد</h1>
        <p>انضم إلى DZ Rewards وابدأ رحلتك.</p>

        <form onSubmit={handleRegister}>
          <label>الاسم</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="أدخل اسمك"
            required
          />

          <label>البريد الإلكتروني</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="example@email.com"
            required
          />

          <label>كلمة المرور</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="6 أحرف على الأقل"
            minLength={6}
            required
          />

          <button
            className="btn"
            type="submit"
            disabled={loading}
            style={{ width: "100%", marginTop: "20px" }}
          >
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </button>
        </form>

        {message && (
          <p style={{ marginTop: "20px" }}>
            {message}
          </p>
        )}

        <p style={{ marginTop: "20px" }}>
          لديك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a>
        </p>

        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
