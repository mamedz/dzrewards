"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const labels = {
  pending: "قيد المراجعة",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
  paid: "تم الدفع"
};

export default function AdminWithdrawalsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notes, setNotes] = useState({});
  const [testCreditBusy, setTestCreditBusy] = useState(false);

  async function load() {
    setError("");
    const { data, error: rpcError } = await supabase.rpc("admin_list_withdrawal_requests");
    if (rpcError) {
      setError("لا تملك صلاحية الإدارة، أو أن إعداد الإدارة لم يُنفّذ بعد في Supabase.");
      setItems([]);
    } else {
      setItems(data || []);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function addTestCredit() {
    if (!window.confirm("إضافة 1000 نقطة اختبار غير قابلة للسحب إلى حساب المدير الحالي؟")) return;
    setTestCreditBusy(true);
    setError("");
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      setError("تعذر التحقق من حساب المدير.");
      setTestCreditBusy(false);
      return;
    }
    const { error: creditError } = await supabase.rpc("admin_add_test_credit", {
      input_user_id: authData.user.id,
      input_amount: 1000
    });
    setTestCreditBusy(false);
    if (creditError) {
      setError("تعذرت إضافة رصيد الاختبار. تأكد من تنفيذ ترحيل test_credits وأن حسابك مدير.");
      return;
    }
    window.alert("تمت إضافة 1000 نقطة اختبار غير قابلة للسحب إلى محفظتك.");
  }

  async function createTestBaridiRequest() {
    if (!window.confirm("إنشاء طلب بريدي موب تجريبي بقيمة 1000 نقطة؟ لن يتم أي تحويل مالي.")) return;
    setTestCreditBusy(true);
    setError("");
    const { error: testError } = await supabase.rpc("admin_create_test_baridimob_request");
    setTestCreditBusy(false);
    if (testError) {
      setError(testError.message.includes("already pending")
        ? "يوجد طلب بريدي موب تجريبي قيد المراجعة بالفعل."
        : "تعذر إنشاء الطلب التجريبي. تأكد من تنفيذ ترحيل safe_test_controls.");
      return;
    }
    await load();
    window.alert("تم إنشاء طلب بريدي موب تجريبي. لا يوجد أي تحويل مالي، ويجب رفض الطلب بعد مراجعته.");
  }

  async function process(id, status) {
    const confirmText = status === "paid"
      ? "تأكيد أن الدفع تم فعلياً؟ سيُسجّل خصم النقاط من محفظة المستخدم."
      : status === "approved"
        ? "هل تريد الموافقة على هذا الطلب؟"
        : "هل تريد رفض هذا الطلب؟";
    if (!window.confirm(confirmText)) return;

    setBusyId(id);
    setError("");
    const { error: actionError } = await supabase.rpc("admin_process_withdrawal", {
      input_request_id: id,
      input_new_status: status,
      input_admin_note: notes[id] || null
    });
    setBusyId("");
    if (actionError) {
      setError("تعذر تنفيذ الإجراء. تحقق من حالة الطلب وإعداد قاعدة البيانات.");
      return;
    }
    await load();
  }

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>جارٍ تحميل لوحة الإدارة...</main>;

  return (
    <main className="container" style={{ paddingTop: 25, maxWidth: 1000 }}>
      <header className="site-header">
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link>
      </header>

      <section className="hero">
        <p>إدارة المنصة</p>
        <h1>مراجعة طلبات السحب</h1>
        <p>لا تضغط «تم الدفع» إلا بعد تنفيذ التحويل فعلياً والتحقق منه.</p>
      </section>

      {error ? <section className="card" role="alert"><p>{error}</p></section> : null}

      <section className="card" style={{ marginBottom: 18 }}>
        <h2>أدوات الاختبار</h2>
        <p>أضف 1000 نقطة تجريبية غير قابلة للسحب إلى محفظة حساب المدير الحالي لاختبار عرض الرصيد فقط.</p>
        <button className="btn" type="button" disabled={testCreditBusy} onClick={addTestCredit}>
          {testCreditBusy ? "جارٍ التنفيذ..." : "إضافة 1000 نقطة اختبار (مرة واحدة)"}
        </button>
        <button className="btn btn-outline" type="button" disabled={testCreditBusy} onClick={createTestBaridiRequest} style={{ marginInlineStart: 10, marginTop: 10 }}>
          إنشاء طلب بريدي موب تجريبي
        </button>
        <p>الطلبات التجريبية موسومة TEST ONLY ولا يمكن تأكيد دفعها؛ اختبر ظهورها ثم ارفضها.</p>
      </section>

      <section className="card">
        <h2>الطلبات ({items.length})</h2>
        {items.length === 0 ? <p>لا توجد طلبات ظاهرة، أو لا تملك صلاحية الإدارة.</p> : items.map((item) => (
          <article key={item.id} style={{ padding: "18px 0", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <strong>{Number(item.amount_points).toLocaleString("en-US")} نقطة</strong>
              <strong>{labels[item.status] || item.status}</strong>
            </div>
            <p>المستخدم: {item.user_id}</p>
            <p>طريقة الدفع: {item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي"}</p>
            <p>بيانات الاستلام: {item.payout_details}</p>
            <small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
            <label htmlFor={"note-" + item.id} style={{ display: "block", marginTop: 12 }}>ملاحظة إدارية</label>
            <input id={"note-" + item.id} value={notes[item.id] || ""} onChange={(e) => setNotes((old) => ({ ...old, [item.id]: e.target.value }))} maxLength={500} placeholder="اختياري" />
            {item.status === "pending" || item.status === "approved" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                {item.status === "pending" ? <button className="btn" disabled={busyId === item.id} onClick={() => process(item.id, "approved")}>موافقة</button> : null}
                <button className="btn btn-outline" disabled={busyId === item.id} onClick={() => process(item.id, "rejected")}>رفض الطلب</button>
                {item.status === "approved" ? <button className="btn" disabled={busyId === item.id} onClick={() => process(item.id, "paid")}>تأكيد الدفع الفعلي</button> : null}
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </main>
  );
}
