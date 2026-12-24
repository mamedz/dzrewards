"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabase";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleRegister(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setLoading(false);
      setMessage("اسم المستخدم يجب أن يكون من 3 إلى 20 حرفاً، ويحتوي على أحرف إنجليزية أو أرقام أو _ فقط.");
      return;
    }

    const { data: available, error: checkError } = await supabase.rpc(
      "is_username_available",
      { input_username: cleanUsername }
    );

    if (checkError) {
      setLoading(false);
      setMessage("تعذر التحقق من اسم المستخدم. تأكد من تطبيق تحديث قاعدة البيانات ثم أعد المحاولة.");
      return;
    }
    if (!available) {
      setLoading(false);
      setMessage("اسم المستخدم محجوز. اختر اسماً آخر.");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          username: cleanUsername,
          referral_code: typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("ref") || null) : null
        },
        emailRedirectTo: "https://affro.store/login"
      }
    });

    setLoading(false);

    if (error) {
      setMessage(error.message.toLowerCase().includes("duplicate") || error.message.toLowerCase().includes("unique")
        ? "اسم المستخدم حُجز للتو. اختر اسماً آخر."
        : "تعذر إنشاء الحساب: " + error.message);
      return;
    }

    if (data.session) {
      setMessage("تم إنشاء حسابك بنجاح!");
    } else {
      setMessage("تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد.");
    }
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>إنشاء حساب جديد</h1>
        <p>انضم إلى DZ Rewards وابدأ رحلتك.</p>

        <form className="auth-form" onSubmit={handleRegister}>
          <div className="auth-field">
            <label htmlFor="register-name">الاسم الكامل</label>
            <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="أدخل اسمك" required maxLength={80} autoComplete="name" />
          </div>

          <div className="auth-field">
            <label htmlFor="register-username">اسم المستخدم</label>
            <input
              id="register-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="مثال: ahmed_23"
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}"
              autoComplete="username"
            />
            <small>3 إلى 20 حرفاً: الإنجليزية والأرقام والشرطة السفلية فقط. لا يمكن تكراره.</small>
          </div>

          <div className="auth-field">
            <label htmlFor="register-email">البريد الإلكتروني</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" required autoComplete="email" />
          </div>

          <div className="auth-field">
            <label htmlFor="register-password">كلمة المرور</label>
            <input id="register-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="6 أحرف على الأقل" minLength={6} required autoComplete="new-password" />
          </div>

          <button className="btn" type="submit" disabled={loading} style={{ width: "100%", marginTop: "20px" }}>
            {loading ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </button>
        </form>

        {message && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{message}</p>}

        <p style={{ marginTop: "20px" }}>لديك حساب بالفعل؟ <a href="/login">تسجيل الدخول</a></p>
        <a href="/">العودة إلى الرئيسية</a>
      </div>
    </main>
  );
}
