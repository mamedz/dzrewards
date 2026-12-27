"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ReferralsPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadReferrals() {
      if (isPreviewAuthDisabled) {
        setCode("DZ-DEMO-2026");
        setCount(3);
        setLoading(false);
        return;
      }

      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth?.user) {
        router.replace("/login");
        return;
      }

      const { data: codeData, error: codeError } = await supabase.rpc("ensure_my_referral_code");
      if (!active) return;

      if (codeError || !codeData) {
        setError("نظام الإحالات يحتاج إلى تفعيل قاعدة البيانات أولاً. لم يتم إنشاء رمز وهمي.");
        setLoading(false);
        return;
      }

      setCode(codeData);

      const { count: referralCount, error: countError } = await supabase
        .from("referrals")
        .select("id", { count: "exact", head: true })
        .eq("referrer_user_id", auth.user.id);

      if (!active) return;
      if (!countError) setCount(referralCount || 0);
      else setError("تعذر تحميل عدد الإحالات حالياً.");

      setLoading(false);
    }

    loadReferrals();
    return () => { active = false; };
  }, [router]);

  const referralLink = code
    ? `${typeof window !== "undefined" ? window.location.origin : "https://affro.store"}/register?ref=${encodeURIComponent(code)}`
    : "";

  async function copyLink() {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("تعذر النسخ تلقائياً. يمكنك تحديد الرابط ونسخه يدوياً.");
    }
  }

  if (loading) return <main className={`container ${cls}`} style={{ paddingTop: 40 }}>{t("جارٍ تحميل الإحالات...")}</main>;

  return (
    <main className="container" style={{ paddingTop: 25, maxWidth: 900 }}>
      {isPreviewAuthDisabled ? <div className="card" role="status" style={{ marginTop: 12, border: "1px solid var(--gold)", textAlign: "center" }}><strong>وضع معاينة — بيانات تجريبية فقط</strong><p>رمز الإحالة وعدد الإحالات للعرض فقط، ولا يسجلان إحالات حقيقية.</p></div> : null}
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
      </header>

      <section className="hero">
        <p>{t("شارك المنصة مع أصدقائك")}</p>
        <h1>{t("نظام الإحالات")}</h1>
        <p>لكل حساب رمز إحالة خاص. تُسجّل الإحالة بعد إنشاء الحساب وربط الرمز، أما المكافآت فلا تُضاف إلا بعد تحديد شروط تأهل ممولة والتحقق منها.</p>
      </section>

      <section className="cards">
        <div className="card">
          <h3>{t("إجمالي الإحالات المسجلة")}</h3>
          <h1>{count}</h1>
          <p>هذا عدد الحسابات المرتبطة برمزك، وليس عدد المكافآت المدفوعة.</p>
        </div>
        <div className="card">
          <h3>{t("مكافآت الإحالة")}</h3>
          <h1>{t("غير مفعّلة")}</h1>
          <p>لن نعرض أرباحاً تقديرية أو نضيف نقاطاً قبل توفر تمويل وشروط موثوقة.</p>
        </div>
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2>{t("رابط دعوتك")}</h2>
        {error ? <p role="alert">{error}</p> : null}
        {code ? (
          <>
            <p style={{ direction: "ltr", textAlign: "left", overflowWrap: "anywhere" }}>{referralLink}</p>
            <p>رمز الإحالة: <strong>{code}</strong></p>
            <button className="btn" type="button" onClick={copyLink}>{copied ? "تم النسخ" : "نسخ رابط الإحالة"}</button>
          </>
        ) : (
          <p>لن يظهر رابط حتى يتم تجهيز قاعدة بيانات الإحالات.</p>
        )}
      </section>
    </main>
  );
}
