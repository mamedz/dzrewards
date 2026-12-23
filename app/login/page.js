
"use client";

import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleLogin(e) {
    e.preventDefault();
    alert("سيتم تفعيل تسجيل الدخول بعد ربط قاعدة البيانات.");
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card">
        <h1>تسجيل الدخول</h1>
        <p>مرحباً بعودتك إلى DZ Rewards</p>

        <form onSubmit={handleLogin}>
          <label>البريد الإلكتروني</label>
          <input
            type="email"
            placeholder="example@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>كلمة المرور</label>
          <input
            type="password"
            placeholder="أدخل كلمة المرور"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button className="btn" type="submit" style={{ width: "100%", marginTop: "20px" }}>
            تسجيل الدخول
          </button>
        </form>

        <p style={{ marginTop: "20px" }}>
          ليس لديك حساب؟ <a href="/register">إنشاء حساب</a>
        </p>

        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
