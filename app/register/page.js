"use client";
import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function RegisterPage() {
  const { t } = useLocale();
  const [name,setName]=useState(""); const [username,setUsername]=useState("");
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [showPassword,setShowPassword]=useState(false);
  const [referralCode,setReferralCode]=useState("");
  const [loading,setLoading]=useState(false); const [message,setMessage]=useState("");

  useState(() => {
    if (typeof window !== "undefined") setReferralCode(new URLSearchParams(window.location.search).get("ref") || "");
  });

  async function handleRegister(e) {
    e.preventDefault(); setLoading(true); setMessage("");
    const cleanUsername=username.trim().toLowerCase();
    if(!/^[a-z0-9_]{3,20}$/.test(cleanUsername)){setLoading(false);setMessage("اسم المستخدم يجب أن يكون من 3 إلى 20 حرفاً، ويحتوي على أحرف إنجليزية أو أرقام أو _ فقط.");return;}
    const {data:available,error:checkError}=await supabase.rpc("is_username_available",{input_username:cleanUsername});
    if(checkError||!available){setLoading(false);setMessage(checkError?"تعذر التحقق من اسم المستخدم. حاول مجدداً.":"اسم المستخدم محجوز. اختر اسماً آخر.");return;}
    const cleanReferral=referralCode.trim().toUpperCase();
    const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{
      data:{full_name:name.trim(),username:cleanUsername,referral_code:cleanReferral||null},
      emailRedirectTo: typeof window!=="undefined" ? new URL("/login",window.location.origin).toString() : undefined
    }});
    setLoading(false);
    if(error){setMessage("تعذر إنشاء الحساب: "+error.message);return;}
    setMessage(data.session?"تم إنشاء حسابك بنجاح!":"تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد.");
  }
  return <main className="container" style={{paddingTop:"60px",maxWidth:"500px"}}><div className="card auth-card">
    <h1>{t("إنشاء حساب جديد")}</h1><p>{t("انضم إلى DZ Rewards وابدأ رحلتك.")}</p>
    <form className="auth-form" onSubmit={handleRegister}>
      <div className="auth-field"><label htmlFor="register-name">{t("الاسم الكامل")}</label><input id="register-name" value={name} onChange={e=>setName(e.target.value)} required maxLength={80} autoComplete="name"/></div>
      <div className="auth-field"><label htmlFor="register-username">{t("اسم المستخدم")}</label><input id="register-username" value={username} onChange={e=>setUsername(e.target.value.replace(/\s/g,""))} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoComplete="username"/><small>{t("3 إلى 20 حرفاً: الإنجليزية والأرقام والشرطة السفلية فقط. لا يمكن تكراره.")}</small></div>
      <div className="auth-field"><label htmlFor="register-email">{t("البريد الإلكتروني")}</label><input id="register-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></div>
      <div className="auth-field"><label htmlFor="register-password">{t("كلمة المرور")}</label><div style={{display:"flex",gap:8}}><input style={{flex:1,minWidth:0}} id="register-password" type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required autoComplete="new-password"/><button className="btn btn-outline" type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"إخفاء كلمة المرور":"إظهار كلمة المرور"}>{showPassword?"إخفاء":"إظهار"}</button></div></div>
      <div className="auth-field"><label htmlFor="register-referral">رمز الإحالة <span>(اختياري)</span></label><input id="register-referral" value={referralCode} onChange={e=>setReferralCode(e.target.value.toUpperCase().replace(/\s/g,""))} maxLength={32} placeholder="أدخل رمز الإحالة إن وجد"/></div>
      <button className="btn" type="submit" disabled={loading} style={{width:"100%",marginTop:20}}>{loading?"جارٍ إنشاء الحساب...":"إنشاء الحساب"}</button>
    </form>
    {message&&<p role="status" aria-live="polite" style={{marginTop:20}}>{message}</p>}
    <p style={{marginTop:20}}>{t("لديك حساب بالفعل؟")} <a href="/login">{t("تسجيل الدخول")}</a></p><a href="/">{t("العودة إلى الرئيسية")}</a>
  </div></main>;
}