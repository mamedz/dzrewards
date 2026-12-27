"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

const statusLabels = {
  pending: "قيد المراجعة",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
  paid: "تم الدفع"
};

const flexyOperators = [
  { value: "Mobilis", label: "موبيليس (Mobilis)" },
  { value: "Djezzy", label: "جيزي (Djezzy)" },
  { value: "Ooredoo", label: "أوريدو (Ooredoo)" }
];

export default function WithdrawalsPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("baridimob");
  const [operator, setOperator] = useState("Mobilis");
  const [details, setDetails] = useState("");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function loadRequests() {
    if (isPreviewAuthDisabled) { setRequests([]); setLoading(false); return; }
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth?.user) {
      router.replace("/login");
      return;
    }

    const { data, error } = await supabase
      .from("withdrawal_requests")
      .select("id, amount_points, payout_method, payout_details, status, created_at, admin_note")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("تعذر تحميل طلبات السحب. تحقق من إعداد قاعدة البيانات.");
    } else {
      setRequests(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (isPreviewAuthDisabled) { setLoading(false); return; }
    loadRequests();
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    if (isPreviewAuthDisabled) {
      setMessage("إرسال طلبات السحب غير متاح في المعاينة. لن يتم إرسال أي طلب أو تنفيذ أي دفع.");
      return;
    }
    setMessage("");

    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setMessage("أدخل مبلغاً صحيحاً بالنقاط.");
      return;
    }

    const phone = details.trim();
    if (method === "flexy" && !/^0[567][0-9]{8}$/.test(phone)) {
      setMessage("أدخل رقم هاتف جزائرياً صحيحاً من 10 أرقام يبدأ بـ 05 أو 06 أو 07.");
      return;
    }
    if (method === "baridimob" && phone.length < 5) {
      setMessage("أدخل بيانات بريدي موب الصحيحة.");
      return;
    }

    const payoutDetails = method === "flexy"
      ? `الشركة: ${operator} | رقم الهاتف: ${phone}`
      : phone;

    setSubmitting(true);
    const { error } = await supabase.rpc("request_withdrawal", {
      input_amount_points: numericAmount,
      input_payout_method: method,
      input_payout_details: payoutDetails
    });
    setSubmitting(false);

    if (error) {
      setMessage(error.message.includes("Insufficient available balance")
        ? "رصيدك المتاح غير كافٍ لهذا الطلب."
        : "تعذر إرسال الطلب. تحقق من إعداد قاعدة البيانات، ثم حاول مجدداً.");
      return;
    }

    setAmount("");
    setDetails("");
    setMessage("تم تسجيل طلبك. حالته الآن قيد المراجعة، وهذا لا يعني أن الدفع تم.");
    await loadRequests();
  }

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>{t("جارٍ تحميل طلبات السحب...")}</main>;

  return (
    <main className="container withdrawals-showcase" style={{ paddingTop: 25, maxWidth: 900 }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
      </header>

      {isPreviewAuthDisabled ? <div className="preview-notice" role="status">وضع معاينة — بيانات تجريبية فقط. السحب الحقيقي وإرسال الطلبات معطّلان.</div> : null}
      <section className="hero">
        <p>{t("السحب اليدوي")}</p>
        <h1>{t("طلبات السحب")}</h1>
        <p>يمكنك تقديم طلب عبر بريدي موب أو فليكسي. تتم مراجعة الطلبات يدوياً، ولا يعتبر إرسال الطلب دليلاً على تنفيذ الدفع.</p>
      </section>

      <section className="card">
        <h2>{t("إنشاء طلب سحب")}</h2>
        <form onSubmit={submitRequest}>
          <label htmlFor="withdraw-amount">{t("المبلغ بالنقاط")}</label>
          <input disabled={isPreviewAuthDisabled} id="withdraw-amount" type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />

          <label htmlFor="withdraw-method" style={{ display: "block", marginTop: 16 }}>{t("طريقة الاستلام")}</label>
          <select disabled={isPreviewAuthDisabled} id="withdraw-method" value={method} onChange={(e) => { setMethod(e.target.value); setDetails(""); }} style={{ width: "100%", padding: 13, marginTop: 8, background: "var(--surface2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 10 }}>
            <option value="baridimob">{t("بريدي موب")}</option>
            <option value="flexy">{t("فليكسي")}</option>
          </select>

          {method === "flexy" ? (
            <>
              <label htmlFor="flexy-operator" style={{ display: "block", marginTop: 16 }}>{t("شركة شريحة الهاتف")}</label>
              <select disabled={isPreviewAuthDisabled} id="flexy-operator" value={operator} onChange={(e) => setOperator(e.target.value)} style={{ width: "100%", padding: 13, marginTop: 8, background: "var(--surface2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 10 }}>
                {flexyOperators.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <label htmlFor="withdraw-details" style={{ display: "block", marginTop: 16 }}>{t("رقم الهاتف المراد تعبئته")}</label>
              <input disabled={isPreviewAuthDisabled} id="withdraw-details" type="tel" inputMode="numeric" autoComplete="tel" value={details} onChange={(e) => setDetails(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} maxLength={10} minLength={10} required placeholder="05XXXXXXXX أو 06XXXXXXXX أو 07XXXXXXXX" />
            </>
          ) : (
            <>
              <label htmlFor="withdraw-details" style={{ display: "block", marginTop: 16 }}>{t("بيانات بريدي موب")}</label>
              <input id="withdraw-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={120} minLength={5} required placeholder="أدخل بيانات الاستلام اللازمة" />
            </>
          )}

          <button className="btn" type="submit" disabled={submitting || isPreviewAuthDisabled} style={{ width: "100%", marginTop: 20 }}>
            {isPreviewAuthDisabled ? "السحب غير متاح في المعاينة" : submitting ? "جارٍ إرسال الطلب..." : "إرسال طلب السحب"}
          </button>
        </form>
        {message ? <p role="status" aria-live="polite">{message}</p> : null}
        <p>يتم حجز المبلغ المطلوب أثناء حالة الطلب «قيد المراجعة» أو «تمت الموافقة»، لمنع تقديم طلبات تتجاوز الرصيد المتاح. لا يوجد تحويل تلقائي للنقاط إلى الدينار في هذه المرحلة.</p>
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2>{t("سجل طلباتي")}</h2>
        {isPreviewAuthDisabled ? <p>ستظهر طلباتك الحقيقية هنا بعد تفعيل تسجيل الدخول في الموقع الأساسي.</p> : requests.length === 0 ? <p>{t("لا توجد طلبات سحب بعد.")}</p> : requests.map((item) => (
          <div key={item.id} style={{ padding: "15px 0", borderBottom: "1px solid var(--border)" }}>
            <strong>{Number(item.amount_points).toLocaleString("en-US")} نقطة</strong>
            <p>{item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي"} — {statusLabels[item.status] || item.status}</p>
            {item.payout_method === "flexy" && item.payout_details ? <small>{item.payout_details}</small> : null}
            <small style={{ display: "block", marginTop: 5 }}>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
            {item.admin_note ? <p>{item.admin_note}</p> : null}
          </div>
        ))}
      </section>
    </main>
  );
}
