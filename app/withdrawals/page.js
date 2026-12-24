"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const statusLabels = {
  pending: "قيد المراجعة",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
  paid: "تم الدفع"
};

export default function WithdrawalsPage() {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("baridimob");
  const [details, setDetails] = useState("");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function loadRequests() {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth?.user) {
      router.replace("/login");
      return;
    }

    const { data, error } = await supabase
      .from("withdrawal_requests")
      .select("id, amount_points, payout_method, status, created_at, admin_note")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("قاعدة بيانات السحب لم تُفعّل بعد. يجب تنفيذ ملف SQL المرفق في Supabase.");
    } else {
      setRequests(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    setMessage("");

    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setMessage("أدخل مبلغاً صحيحاً بالنقاط.");
      return;
    }
    if (details.trim().length < 5) {
      setMessage("أدخل رقم الحساب أو رقم الهاتف الصحيح لاستلام الدفع.");
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.rpc("request_withdrawal", {
      input_amount_points: numericAmount,
      input_payout_method: method,
      input_payout_details: details.trim()
    });
    setSubmitting(false);

    if (error) {
      setMessage(error.message.includes("Insufficient available balance")
        ? "رصيدك المتاح غير كافٍ لهذا الطلب."
        : "تعذر إرسال الطلب. تأكد من تنفيذ إعداد قاعدة البيانات، ثم حاول مجدداً.");
      return;
    }

    setAmount("");
    setDetails("");
    setMessage("تم تسجيل طلبك. حالته الآن قيد المراجعة، وهذا لا يعني أن الدفع تم.");
    await loadRequests();
  }

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>جارٍ تحميل طلبات السحب...</main>;

  return (
    <main className="container" style={{ paddingTop: 25, maxWidth: 900 }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">لوحة التحكم</Link>
      </header>

      <section className="hero">
        <p>السحب اليدوي</p>
        <h1>طلبات السحب</h1>
        <p>يمكنك تقديم طلب عبر بريدي موب أو فليكسي. تتم مراجعة الطلبات يدوياً، ولا يعتبر إرسال الطلب دليلاً على تنفيذ الدفع.</p>
      </section>

      <section className="card">
        <h2>إنشاء طلب سحب</h2>
        <form onSubmit={submitRequest}>
          <label htmlFor="withdraw-amount">المبلغ بالنقاط</label>
          <input id="withdraw-amount" type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />

          <label htmlFor="withdraw-method" style={{ display: "block", marginTop: 16 }}>طريقة الاستلام</label>
          <select id="withdraw-method" value={method} onChange={(e) => setMethod(e.target.value)} style={{ width: "100%", padding: 13, marginTop: 8, background: "var(--surface2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 10 }}>
            <option value="baridimob">بريدي موب</option>
            <option value="flexy">فليكسي</option>
          </select>

          <label htmlFor="withdraw-details" style={{ display: "block", marginTop: 16 }}>رقم الهاتف أو بيانات الاستلام</label>
          <input id="withdraw-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={120} minLength={5} required placeholder="أدخل البيانات اللازمة للاستلام" />

          <button className="btn" type="submit" disabled={submitting} style={{ width: "100%", marginTop: 20 }}>
            {submitting ? "جارٍ إرسال الطلب..." : "إرسال طلب السحب"}
          </button>
        </form>
        {message ? <p role="status" aria-live="polite">{message}</p> : null}
        <p>يتم حجز المبلغ المطلوب أثناء حالة الطلب «قيد المراجعة» أو «تمت الموافقة»، لمنع تقديم طلبات تتجاوز الرصيد المتاح. لا يوجد تحويل تلقائي للنقاط إلى الدينار في هذه المرحلة.</p>
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2>سجل طلباتي</h2>
        {requests.length === 0 ? <p>لا توجد طلبات سحب بعد.</p> : requests.map((item) => (
          <div key={item.id} style={{ padding: "15px 0", borderBottom: "1px solid var(--border)" }}>
            <strong>{Number(item.amount_points).toLocaleString("en-US")} نقطة</strong>
            <p>{item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي"} — {statusLabels[item.status] || item.status}</p>
            <small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
            {item.admin_note ? <p>{item.admin_note}</p> : null}
          </div>
        ))}
      </section>
    </main>
  );
}
