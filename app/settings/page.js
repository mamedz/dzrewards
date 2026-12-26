"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function SettingsPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function changePassword(e) {
    e.preventDefault();
    setMessage("");
    if (password.length < 6) {
      setMessage(t("كلمة المرور يجب ألا تقل عن 6 أحرف."));
      return;
    }
    if (password !== confirm) {
      setMessage(t("كلمتا المرور غير متطابقتين."));
      return;
    }
    setBusy(true);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setBusy(false);
      router.replace("/login");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    setMessage(error
      ? t("تعذر تغيير كلمة المرور: ") + error.message
      : t("تم تغيير كلمة المرور بنجاح."));
    if (!error) {
      setPassword("");
      setConfirm("");
    }
  }

  return (
    <main className="container page-shell">
      <header className="app-header">
        <Link href="/" className="brand"><span className="brand-mark">DZ</span><span>DZ <b>REWARDS</b></span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة الحساب")}</Link>
      </header>
      <section className="page-heading">
        <span className="eyebrow">{t("الحساب")}</span>
        <h1>{t("إعدادات الحساب")}</h1>
        <p>{t("إدارة أمان حسابك وكلمة المرور.")}</p>
      </section>
      <section className="card">
        <h2>{t("تغيير كلمة المرور")}</h2>
        <form className="auth-form" onSubmit={changePassword}>
          <div className="auth-field">
            <label htmlFor="new-password">{t("كلمة المرور الجديدة")}</label>
            <input id="new-password" type={show ? "text" : "password"} value={password}
              onChange={(e) => setPassword(e.target.value)} minLength={6} required autoComplete="new-password" />
          </div>
          <div className="auth-field">
            <label htmlFor="confirm-password">{t("تأكيد كلمة المرور")}</label>
            <input id="confirm-password" type={show ? "text" : "password"} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} minLength={6} required autoComplete="new-password" />
          </div>
          <button type="button" className="btn btn-outline" onClick={() => setShow((v) => !v)}>
            {show ? t("إخفاء كلمة المرور") : t("إظهار كلمة المرور")}
          </button>
          <button className="btn" disabled={busy}>
            {busy ? t("جارٍ الحفظ...") : t("حفظ كلمة المرور الجديدة")}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
