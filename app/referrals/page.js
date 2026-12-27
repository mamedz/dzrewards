"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function ReferralsPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [count, setCount] = useState(0);
  const [qualifiedCount, setQualifiedCount] = useState(0);
  const [commissionPoints, setCommissionPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    let active = true;

    async function loadReferrals() {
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

      const { count: qualified, error: qualifiedError } = await supabase
        .from("referrals")
        .select("id", { count: "exact", head: true })
        .eq("referrer_user_id", auth.user.id)
        .eq("status", "qualified");
      if (!active) return;
      if (!qualifiedError) setQualifiedCount(qualified || 0);
      else setError("تعذر التحقق من عدد الإحالات المؤهلة؛ لا تعتمد على العدد الظاهر قبل إعادة المحاولة.");

      const { data: commissionRows, error: commissionError } = await supabase
        .from("wallet_transactions")
        .select("transaction_type, amount")
        .eq("user_id", auth.user.id)
        .ilike("description", "Referral commission%");
      if (!active) return;
      if (!commissionError) {
        const total = (commissionRows || []).reduce((sum, row) =>
          sum + (row.transaction_type === "credit" ? Number(row.amount) : -Number(row.amount)), 0);
        setCommissionPoints(Math.max(0, total));
      } else {
        setError("تعذر تحميل عمولات الإحالة حالياً.");
      }

      setLoading(false);
    }

    loadReferrals();
    return () => { active = false; };
  }, [router]);

  const referralLink = code && origin
    ? `${origin}/register?ref=${encodeURIComponent(code)}`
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

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>{t("جارٍ تحميل الإحالات...")}</main>;

  return (
    <main className="container" style={{ paddingTop: 25, maxWidth: 900 }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
      </header>

      <section className="hero">
        <p>{t("شارك المنصة مع أصدقائك")}</p>
        <h1>{t("نظام الإحالات")}</h1>
        <p>لكل حساب رمز إحالة خاص. تحصل على 1000 نقطة عند تأهل كل إحالة، إضافة إلى عمولة 1% من نقاط العروض المؤكدة التي يحصل عليها كل شخص دعوته.</p>
      </section>

      <section className="cards">
        <div className="card">
          <h3>{t("إجمالي الإحالات المسجلة")}</h3>
          <h1>{count}</h1>
          <p>الإحالات المؤهلة: <strong>{qualifiedCount}</strong>. كل إحالة مؤهلة تمنحك 1000 نقطة.</p>
        </div>
        <div className="card">
          <h3>{t("مكافآت الإحالة")}</h3>
          <h1>1000 {t("نقطة")}</h1>
          <p>مكافآت مؤهلة حتى الآن: <strong>{qualifiedCount * 1000}</strong> نقطة.</p>
          <p>تُضاف 1000 نقطة لكل إحالة مؤهلة بعد تأكيد أول عرض مكتمل ومقبول، ولا تُحتسب الحسابات الوهمية أو الإحالات المكررة.</p>
          <p>عمولة العروض المكتسبة من الإحالات (1%): <strong>{commissionPoints.toFixed(4)}</strong> نقطة صافية بعد عكس العمليات الملغاة.</p>
          <p>شرط السحب: 5 إحالات مؤهلة على الأقل. لديك {qualifiedCount} من 5.</p>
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
