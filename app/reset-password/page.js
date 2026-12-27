"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";

export default function ResetPasswordPage() {
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function submit(e) {
    e.preventDefault(); setMessage("");
    if(password.length<8 || password!==confirm) {
      setMessage(password.length<8 ? "كلمة المرور يجب ألا تقل عن 8 أحرف." : "كلمتا المرور غير متطابقتين.");
      return;
    }
    if (isPreviewAuthDisabled) { setMessage("تغيير كلمة المرور غير مفعّل في المعاينة التجريبية."); return; }
    setBusy(true);
    const {error}=await supabase.auth.updateUser({password});
    setBusy(false);
    setMessage(error ? "تعذر تحديث كلمة المرور: "+error.message : "تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.");
    if(!error){setPassword("");setConfirm("");}
  }
  return <main className="container" style={{maxWidth:500,paddingTop:60}}>
    <section className="card auth-card">
      <h1>تعيين كلمة مرور جديدة</h1>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field"><label htmlFor="reset-new">كلمة المرور الجديدة</label><input id="reset-new" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete="new-password" /></div>
        <div className="auth-field"><label htmlFor="reset-confirm">تأكيد كلمة المرور</label><input id="reset-confirm" type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={8} required autoComplete="new-password" /></div>
        <button className="btn" disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ كلمة المرور الجديدة"}</button>
      </form>
      {message && <p role="status">{message}</p>}
      <Link href="/login">تسجيل الدخول</Link>
    </section>
  </main>;
}
