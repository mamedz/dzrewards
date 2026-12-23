
"use client";

import { useState } from "react";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  function handleRegister(e) {
    e.preventDefault();

    if (password !== confirmPassword) {
      alert("كلمتا المرور غير متطابقتين.");
      return;
    }

    alert("سيتم تفعيل إنشاء الحساب بعد ربط قاعدة البيانات.");
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card">
        <h1>إنشاء حساب جديد</h1>
        <p>انضم إلى DZ Rewards وابدأ اكتشاف العروض.</p>

        <form onSubmit={handleRegister}>
          <label>الاسم</label>
          <input
            type="text"
            placeholder="أدخل اسمك"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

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
            placeholder="6 أحرف على الأقل"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <label>تأكيد كلمة المرور</label>
          <input
            type="password"
            placeholder="أعد إدخال كلمة المرور"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />

          <button className="btn" type="submit" style={{ width: "100%", marginTop: "20px" }}>
            إنشاء الحساب
          </button>
        </form>

        <p style={{ marginTop: "20px" }}>
          لديك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a>
        </p>

        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
