"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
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
  const [qualifiedReferrals, setQualifiedReferrals] = useState(0);
  const [withdrawalReferralExempt, setWithdrawalReferralExempt] = useState(false);
  const [referralsLoadError, setReferralsLoadError] = useState(false);
  const [mandatoryTasks, setMandatoryTasks] = useState([]);
  const [mandatoryTasksError, setMandatoryTasksError] = useState(false);

  async function loadRequests() {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth?.user) {
      router.replace("/login");
      return;
    }

    const { data: mandatoryData, error: mandatoryError } = await supabase.rpc("user_list_my_withdrawal_tasks");
    if (!mandatoryError) setMandatoryTasks(mandatoryData || []); else setMandatoryTasksError(true);

    const { data: exemptionData, error: exemptionError } = await supabase.rpc("my_withdrawal_referral_exemption");
    if (!exemptionError) setWithdrawalReferralExempt(exemptionData === true);

    const { count: qualified, error: referralError } = await supabase
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_user_id", auth.user.id)
      .eq("status", "qualified");
    if (!referralError) {
      setQualifiedReferrals(qualified || 0);
      setReferralsLoadError(false);
    } else {
      setReferralsLoadError(true);
      setMessage("تعذر التحقق من إحالاتك المؤهلة. حدّث الصفحة قبل محاولة السحب.");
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
    loadRequests();
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    setMessage("");

    if (referralsLoadError) {
      setMessage("لا يمكن التحقق من أهلية السحب حالياً. حدّث الصفحة وحاول مجدداً.");
      return;
    }

    if (mandatoryTasksError) { setMessage("تعذر التحقق من المهام الإجبارية للسحب. حدّث الصفحة قبل المحاولة."); return; }
    if (mandatoryTasks.some(task => task.status !== "approved")) { setMessage("أكمل المهام الإجبارية للسحب وانتظر اعتماد إنجازها من الإدارة."); return; }
    if (qualifiedReferrals < 5 && !withdrawalReferralExempt) {
      setMessage(`للسحب يجب إكمال 5 إحالات مؤهلة. لديك ${qualifiedReferrals} وتحتاج ${5 - qualifiedReferrals} أخرى.`);
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount < 10000) {
      setMessage("الحد الأدنى للسحب هو 10,000 نقطة (1,000 دج).");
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
      const serverMessage = error.message || "";
      if (serverMessage.includes("Insufficient available balance")) {
        setMessage("رصيدك المتاح غير كافٍ لهذا الطلب.");
      } else if (serverMessage.includes("Five qualified referrals are required")) {
        setMessage("يشترط إكمال 5 إحالات مؤهلة قبل السحب. حدّث الصفحة للتحقق من العدد.");
        await loadRequests();
      } else if (serverMessage.includes("Mandatory withdrawal tasks are incomplete")) {
        setMessage("لا يمكنك السحب بعد. أكمل جميع المهام الإجبارية للسحب وانتظر اعتماد إنجازها من الإدارة.");
      } else if (serverMessage.includes("Minimum withdrawal is 10000")) {
        setMessage("الحد الأدنى للسحب هو 10,000 نقطة (1,000 دج).");
      } else {
        setMessage("تعذر إرسال الطلب. تحقق من البيانات والاتصال ثم حاول مجدداً.");
      }
      return;
    }

    setAmount("");
    setDetails("");
    setMessage("تم تسجيل طلبك. حالته الآن قيد المراجعة، وهذا لا يعني أن الدفع تم.");
    await loadRequests();
  }

  if (loading) return <main className="container" style={{ paddingTop: 40 }}>{t("جارٍ تحميل طلبات السحب...")}</main>;

  return (
    <main className="container withdrawals-page" style={{ paddingTop: 25, maxWidth: 900 }}>
      <section className="withdrawals-heading">
        <div className="withdrawals-heading-copy">
          <span className="withdrawals-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 9h18M15 14h.01"/></svg></span>
          <div>
            <h1>السحب</h1>
            <p>حوّل نقاطك إلى رصيد حقيقي بسهولة وسرعة.</p>
          </div>
        </div>
        <div className="withdrawals-wallet-art" aria-hidden="true">
          <svg viewBox="0 0 190 150" role="img">
            <defs>
              <linearGradient id="wrLeather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#526b50"/><stop offset=".22" stopColor="#17291c"/><stop offset=".72" stopColor="#050d08"/><stop offset="1" stopColor="#293c2b"/></linearGradient>
              <linearGradient id="wrGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff18b"/><stop offset=".45" stopColor="#f4d34e"/><stop offset="1" stopColor="#b77f08"/></linearGradient>
              <linearGradient id="wrEdge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#81947a"/><stop offset="1" stopColor="#253a29"/></linearGradient>
              <filter id="wrShadow" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="5"/></filter>
            </defs>
            <ellipse cx="95" cy="133" rx="74" ry="9" fill="#00df68" opacity=".22" filter="url(#wrShadow)"/>
            <path d="M39 47Q39 35 53 35H132Q146 35 146 49V117Q146 128 133 128H53Q39 128 39 115Z" fill="#010704" stroke="#51634e" strokeWidth="4"/>
            <path d="M46 49Q46 42 55 42H128Q139 42 139 52V112Q139 120 130 120H55Q46 120 46 111Z" fill="url(#wrLeather)" stroke="url(#wrEdge)" strokeWidth="2"/>
            <path d="M49 55Q49 47 59 47H126Q135 47 135 57V104Q135 113 126 113H59Q49 113 49 104Z" fill="none" stroke="#71846c" strokeWidth="1.4" opacity=".7"/>
            <path d="M121 65h31q10 0 10 10v23q0 10-10 10h-31q-10 0-10-10V75q0-10 10-10Z" fill="#17251a" stroke="#657b5d" strokeWidth="3"/>
            <path d="M116 74h42" stroke="#9eae8e" strokeWidth="1.5" opacity=".65"/>
            <circle cx="143" cy="87" r="5.2" fill="url(#wrGold)" stroke="#8f680c" strokeWidth="1"/>
            <path d="M70 26v11c0 5 9 9 20 9s20-4 20-9V26" fill="url(#wrGold)" stroke="#a87d12" strokeWidth="1.5"/>
            <ellipse cx="90" cy="26" rx="20" ry="8" fill="url(#wrGold)" stroke="#ffe98b" strokeWidth="1.6"/>
            <path d="M83 25h14M90 19v13" stroke="#a87a0c" strokeWidth="1.3"/>
            <g fill="url(#wrGold)" stroke="#a77a0d" strokeWidth="1.2">
              <path d="M12 112v8c0 4 8 7 18 7s18-3 18-7v-8Z"/><ellipse cx="30" cy="112" rx="18" ry="6"/><path d="M12 105v7c0 4 8 7 18 7s18-3 18-7v-7Z"/><ellipse cx="30" cy="105" rx="18" ry="6"/>
              <path d="M43 122v6c0 3 7 6 15 6s15-3 15-6v-6Z"/><ellipse cx="58" cy="122" rx="15" ry="5"/><path d="M43 116v6c0 3 7 6 15 6s15-3 15-6v-6Z"/><ellipse cx="58" cy="116" rx="15" ry="5"/>
            </g>
            <circle cx="90" cy="26" r="2" fill="#fff5b0"/>
          </svg>
        </div>
      </section>
      <section className="withdrawal-rules-grid" aria-label="تفاصيل السحب">
        <div className="withdrawal-rule-card withdrawal-rule-minimum">
          <span aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8M12 8v8"/></svg></span>
          <div><small>الحد الأدنى</small><strong>10,000 نقطة (1,000 دج)</strong></div>
        </div>
        <div className="withdrawal-rule-card">
          <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/></svg></span>
          <div><small>سعر التحويل</small><strong>1,000 = 100 دج</strong></div>
        </div>
        <div className="withdrawal-rule-card withdrawal-referral-rule">
          <span aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3.5 19c.4-3.1 2.3-5 5.5-5s5.1 1.9 5.5 5M15 14c2.8-.2 4.7 1.3 5.5 4"/></svg></span>
          <div><small>شرط السحب</small><strong>{withdrawalReferralExempt ? "استثناء إداري" : referralsLoadError ? "تعذر التحقق" : <>5 إحالات</>}</strong></div>
        </div>
      </section>

      {mandatoryTasks.length > 0 || mandatoryTasksError ? <section className="card" style={{ marginTop: 18 }}>
        <h2>المهام المطلوبة قبل السحب</h2>
        {mandatoryTasksError ? <p role="alert">تعذر تحميل شروط المهام حالياً. حدّث الصفحة للمحاولة مجدداً.</p> : mandatoryTasks.map(task => <div key={task.task_id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 12px",border:"1px solid var(--border)",borderRadius:12,marginTop:8}}>
          <strong><span aria-hidden="true" style={{display:"inline-flex",width:30,height:30,verticalAlign:"middle",marginInlineEnd:8}}>{task.icon?.startsWith("http")?<img src={task.icon} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/>:task.icon||"🎯"}</span>{task.title}</strong>
          <span style={{whiteSpace:"nowrap"}}>{task.status==="approved"?"✓ مكتملة":task.status==="submitted"?"قيد المراجعة":"غير مكتملة"}</span>
        </div>)}
      </section> : null}

      <section className="card withdrawal-form-card">
        <h2><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Z"/><path d="m10.1 13.9 5-5"/></svg></span> {t("إنشاء طلب سحب")}</h2>
        <form onSubmit={submitRequest}>
          <label htmlFor="withdraw-amount">{t("المبلغ بالنقاط")}</label>
          <div className="withdrawal-amount-wrap"><span aria-hidden="true"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v4c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 10v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4M4 14v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4"/></svg></span><input id="withdraw-amount" type="number" min="10000" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="أدخل عدد النقاط (الحد الأدنى 10,000)" /></div>

          <label htmlFor="withdraw-method" style={{ display: "block", marginTop: 16 }}>{t("طريقة الاستلام")}</label>
          <div className="withdrawal-method-picker" role="group" aria-label="طريقة الاستلام">
            <button type="button" className={method === "baridimob" ? "withdrawal-method-option is-selected" : "withdrawal-method-option"} aria-pressed={method === "baridimob"} onClick={() => { setMethod("baridimob"); setDetails(""); }}>
              <span className="withdrawal-method-radio" aria-hidden="true" /> <strong>{t("بريدي موب")}</strong> <span className="withdrawal-method-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h18v12H3zM3 10h18M7 14h4"/></svg></span>
            </button>
            <button type="button" className={method === "flexy" ? "withdrawal-method-option is-selected" : "withdrawal-method-option"} aria-pressed={method === "flexy"} onClick={() => { setMethod("flexy"); setDetails(""); }}>
              <span className="withdrawal-method-radio" aria-hidden="true" /> <strong>{t("فليكسي")}</strong> <span className="withdrawal-method-mark flexy-mark" aria-hidden="true">Flexy</span>
            </button>
          </div>

          {method === "flexy" ? (
            <>
              <label htmlFor="flexy-operator" style={{ display: "block", marginTop: 16 }}>{t("شركة شريحة الهاتف")}</label>
              <select id="flexy-operator" value={operator} onChange={(e) => setOperator(e.target.value)} style={{ width: "100%", padding: 13, marginTop: 8, background: "var(--surface2)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 10 }}>
                {flexyOperators.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <label htmlFor="withdraw-details" style={{ display: "block", marginTop: 16 }}>{t("رقم الهاتف المراد تعبئته")}</label>
              <input id="withdraw-details" type="tel" inputMode="numeric" autoComplete="tel" value={details} onChange={(e) => setDetails(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} maxLength={10} minLength={10} required placeholder="05XXXXXXXX أو 06XXXXXXXX أو 07XXXXXXXX" />
            </>
          ) : (
            <>
              <label htmlFor="withdraw-details" style={{ display: "block", marginTop: 16 }}>{t("بيانات بريدي موب")}</label>
              <input id="withdraw-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={120} minLength={5} required placeholder="أدخل رقم هاتف بريدي موب" />
            </>
          )}

          <button className="btn" type="submit" disabled={submitting} style={{ width: "100%", marginTop: 20 }}>
            {submitting ? "جارٍ إرسال الطلب..." : "إرسال طلب السحب"}
          </button>
        </form>
        {message ? <p role="status" aria-live="polite">{message}</p> : null}
      </section>

      <section className="card withdrawal-history-card" style={{ marginTop: 24 }}>
        <h2><span aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg></span> سجل طلبات السحب</h2><p className="withdrawal-history-subtitle">تابع حالة جميع طلبات السحب الخاصة بك.</p>
        {requests.length === 0 ? <p className="withdrawal-empty-state"><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg></span> لا توجد طلبات حالياً</p> : requests.map((item) => (
          <article className={"withdrawal-history-item withdrawal-status-" + item.status} id={"withdrawal-" + item.id} key={item.id} style={{ scrollMarginTop: 110 }}><div className="withdrawal-history-item-top"><strong>{Number(item.amount_points).toLocaleString("en-US")} نقطة</strong><span className="withdrawal-status-pill">{statusLabels[item.status] || item.status}</span></div>
            <p className="withdrawal-history-method"><span className={"withdrawal-history-method-icon " + (item.payout_method === "flexy" ? "is-flexy" : "")} aria-hidden="true">{item.payout_method === "baridimob" ? <svg viewBox="0 0 24 24"><path d="M3 7h18v12H3zM3 10h18M7 14h4"/></svg> : "F"}</span>{item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي"}</p>
            {item.payout_method === "flexy" && item.payout_details ? <small>{item.payout_details}</small> : null}
            <small className="withdrawal-history-date">{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
            {item.admin_note ? <p>{item.admin_note}</p> : null}
          </article>
        ))}
      </section>

      <section className="withdrawal-final-note"><strong>ملاحظة:</strong> يتم حجز المبلغ أثناء معالجة الطلب، ولا يمكن تقديم طلب جديد في حالة وجود طلب قيد المراجعة.</section>
    </main>
  );
}
