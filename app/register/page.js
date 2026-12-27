"use client";

import { useEffect, useState } from "react";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function RegisterPage() {
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code) setReferralCode(code.toUpperCase().replace(/\s/g, ""));
  }, []);

  async function handleRegister(e) {
    e.preventDefault();
    if (isPreviewAuthDisabled) {
      setMessage(t("إنشاء الحساب غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط."));
      return;
    }
    setLoading(true);
    setMessage("");

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setLoading(false);
      setMessage(t("اسم المستخدم يجب أن يكون من 3 إلى 20 حرفاً، ويحتوي على أحرف إنجليزية أو أرقام أو _ فقط."));
      return;
    }

    const { data: available, error: checkError } = await supabase.rpc(
      "is_username_available",
      { input_username: cleanUsername }
    );

    if (checkError) {
      setLoading(false);
      setMessage(t("تعذر التحقق من اسم المستخدم. تأكد من تطبيق تحديث قاعدة البيانات ثم أعد المحاولة."));
      return;
    }
    if (!available) {
      setLoading(false);
      setMessage(t("اسم المستخدم محجوز. اختر اسماً آخر."));
      return;
    }

    const cleanReferral = referralCode.trim().toUpperCase();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: name.trim(),
          username: cleanUsername,
          referral_code: cleanReferral || null
        },
        emailRedirectTo: new URL("/login", window.location.origin).toString()
      }
    });

    setLoading(false);

    if (error) {
      const duplicate = error.message.toLowerCase().includes("duplicate") ||
        error.message.toLowerCase().includes("unique");
      setMessage(duplicate
        ? t("اسم المستخدم حُجز للتو. اختر اسماً آخر.")
        : t("تعذر إنشاء الحساب: ") + error.message);
      return;
    }

    setMessage(data.session
      ? t("تم إنشاء حسابك بنجاح!")
      : t("تم التسجيل بنجاح. افتح بريدك الإلكتروني واضغط على رابط التأكيد."));
  }

  return (
    <main className="container" style={{ paddingTop: "60px", maxWidth: "500px" }}>
      <div className="card auth-card">
        <h1>{t("إنشاء حساب جديد")}</h1>
        <p>{t("انضم إلى DZ Rewards وابدأ رحلتك.")}</p>
        <form className="auth-form" onSubmit={handleRegister}>
          <div className="auth-field">
            <label htmlFor="register-name">{t("الاسم الكامل")}</label>
            <input id="register-name" type="text" value={name} onChange={(e) => setName(e.target.value)}
              placeholder={t("أدخل اسمك")} required maxLength={80} autoComplete="name" />
          </div>
          <div className="auth-field">
            <label htmlFor="register-username">{t("اسم المستخدم")}</label>
            <input id="register-username" type="text" value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              placeholder="ahmed_23" required minLength={3} maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}" autoComplete="username" />
            <small>{t("3 إلى 20 حرفاً: الإنجليزية والأرقام والشرطة السفلية فقط. لا يمكن تكراره.")}</small>
          </div>
          <div className="auth-field">
            <label htmlFor="register-email">{t("البريد الإلكتروني")}</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com" required autoComplete="email" />
          </div>
          <div className="auth-field">
            <label htmlFor="register-password">{t("كلمة المرور")}</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input style={{ flex: 1, minWidth: 0 }} id="register-password"
                type={showPassword ? "text" : "password"} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder={t("8 أحرف على الأقل")}
                minLength={8} required autoComplete="new-password" />
              <button className="btn btn-outline" type="button" onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? t("إخفاء") : t("إظهار")}
              </button>
            </div>
          </div>
          <div className="auth-field">
            <label htmlFor="register-referral">{t("رمز الإحالة")} <span>({t("اختياري")})</span></label>
            <input id="register-referral" type="text" value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
              maxLength={32} placeholder={t("أدخل رمز الإحالة إن وجد")} autoComplete="off" />
          </div>
          <button className="btn" type="submit" disabled={loading || isPreviewAuthDisabled}
            style={{
              width: "100%",
              marginTop: "20px",
              ...(isPreviewAuthDisabled ? {
                background: "#26352e",
                borderColor: "#52645a",
                color: "#aab6ae",
                boxShadow: "none",
                cursor: "not-allowed",
                opacity: 1
              } : {})
            }}>
            {loading ? t("جارٍ إنشاء الحساب...") : t("إنشاء الحساب")}
          </button>
        </form>
        {isPreviewAuthDisabled && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{t("إنشاء الحساب غير متاح في نسخة المعاينة. هذه النسخة مخصصة لمراجعة التصميم فقط.")}</p>}
        {message && <p role="status" aria-live="polite" style={{ marginTop: "20px" }}>{message}</p>}
        <p style={{ marginTop: "20px" }}>{t("لديك حساب بالفعل؟")} <a href="/login">{t("تسجيل الدخول")}</a></p>
        <a href="/">{t("العودة إلى الرئيسية")}</a>
      </div>
    </main>
  );
}
