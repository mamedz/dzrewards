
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
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage(
      data.session
        ? "تم إنشاء حسابك بنجاح!"
        : "تم التسجيل. تحقق من بريدك الإلكتروني لتأكيد الحساب."
    );
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card">
        <h1>إنشاء حساب جديد</h1>
        <p>انضم إلى DZ Rewards</p>

        <form onSubmit={handleRegister}>
          <label>الاسم</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <label>البريد الإلكتروني</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>كلمة المرور</label>
          <input
            type="password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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

        {message && <p style={{ marginTop: "20px" }}>{message}</p>}

        <p>
          لديك حساب؟ <a href="/login">تسجيل الدخول</a>
        </p>
        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
