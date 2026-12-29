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
    <main className="container referrals-page" style={{ paddingTop: 25, maxWidth: 900 }}>


      <section className="cards referrals-stats">
        <div className="card referral-stat-card">
          <span className="referral-stat-icon">♧</span>
          <h3>إجمالي الإحالات</h3>
          <h1>{count}</h1>
          <p>المؤهلة: <strong>{qualifiedCount}</strong></p>
        </div>
        <div className="card referral-stat-card referral-reward-card">
          <span className="referral-stat-icon">🎁</span>
          <h3>مكافأة كل إحالة مؤهلة</h3>
          <h1>1000 {t("نقطة")}</h1>
          <div className="referral-terms">
            <p>تُضاف بعد قبول أول عرض مكتمل.</p>
            <p>عمولة إضافية: <strong>1%</strong> من نقاط العروض.</p>
            <p>السحب يتطلب <strong>5 إحالات مؤهلة</strong>.</p>
          </div>
          <small>مكافآتك المكتسبة: <strong>{(qualifiedCount * 1000).toLocaleString("en-US")} نقطة</strong> · عمولاتك: <strong>{commissionPoints.toFixed(2)} نقطة</strong></small>
        </div>
      </section>

      <section className="card referral-link-card" style={{ marginTop: 24 }}>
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
