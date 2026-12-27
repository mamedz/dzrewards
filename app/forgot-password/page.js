"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";

export default function ForgotPasswordPage() {
  const [email,setEmail]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function submit(e) {
    e.preventDefault(); setMessage("");
    if (isPreviewAuthDisabled) { setMessage("استعادة كلمة المرور غير مفعّلة في المعاينة التجريبية."); return; }
    setBusy(true);
    const {error}=await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + "/reset-password"
    });
    setBusy(false);
    setMessage(error ? "تعذر إرسال رابط الاستعادة: " + error.message : "إذا كان البريد مسجلاً، فستصلك رسالة تتضمن رابط إعادة تعيين كلمة المرور.");
  }
  return <main className="container" style={{maxWidth:500,paddingTop:60}}>
    <section className="card auth-card">
      <h1>استعادة كلمة المرور</h1>
      <p>أدخل بريدك الإلكتروني لنرسل لك رابط إعادة التعيين.</p>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field"><label htmlFor="reset-email">البريد الإلكتروني</label><input id="reset-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required /></div>
        <button className="btn" disabled={busy}>{busy ? "جارٍ الإرسال..." : "إرسال رابط الاستعادة"}</button>
      </form>
      {message && <p role="status">{message}</p>}
      <Link href="/login">العودة إلى تسجيل الدخول</Link>
    </section>
  </main>;
}
