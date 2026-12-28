"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";
import OfferwallBanner from "../../components/OfferwallBanner";

const categories = [
  { id: "all", label: "الكل", icon: "✦" },
  { id: "offers", label: "العروض", icon: "🎁" },
  { id: "surveys", label: "الاستطلاعات", icon: "📝" },
  { id: "tasks", label: "المهام", icon: "✅" },
  { id: "ptc", label: "إعلانات PTC", icon: "▶️" },
  { id: "shortlinks", label: "الروابط المختصرة", icon: "🔗" },
  { id: "games", label: "الألعاب", icon: "🎮" },
  { id: "apps", label: "التطبيقات", icon: "📱" },
  { id: "other", label: "أخرى", icon: "⚡" }
];

function categoryFor(offer) {
  if (["offers", "surveys", "tasks", "ptc", "shortlinks"].includes(offer.kind)) return offer.kind;
  const value = `${offer.category || ""} ${offer.type || ""} ${offer.name || ""}`.toLowerCase();
  if (/game|لعب|ألعاب/.test(value)) return "games";
  if (/survey|استطلاع/.test(value)) return "surveys";
  if (/app|install|تطبيق/.test(value)) return "apps";
  return "offers";
}

const arabicOfferNames = {
  "ClickTray: Auto Clicker & AFK Tool": "ClickTray: أداة النقر التلقائي والعمل في الخلفية",
};

function displayOfferName(name) {
  return arabicOfferNames[name] || name;
}

function formatPoints(value) {
  const amount = Number(value ?? NaN);
  if (!Number.isFinite(amount)) return "—";
  return amount.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export default function OffersPage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [offers, setOffers] = useState([]);
  const [activeView, setActiveView] = useState("available");
  const [myOffers, setMyOffers] = useState([]);
  const [myOffersLoading, setMyOffersLoading] = useState(false);
  const [myOffersError, setMyOffersError] = useState("");
  const [selectedCompletedGoalIds, setSelectedCompletedGoalIds] = useState([]);
  const [counts, setCounts] = useState({});
  const [moduleStatus, setModuleStatus] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [selectedOfferDetails, setSelectedOfferDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [taskProof, setTaskProof] = useState("");
  const [taskProofImage, setTaskProofImage] = useState(null);
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [taskSubmitMessage, setTaskSubmitMessage] = useState("");
  const openOfferDetails = useCallback(async (offer) => {
    setSelectedOffer(offer);
    setSelectedOfferDetails(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      if (offer.provider === "api") {
        setSelectedOfferDetails({
          id: offer.sourceId,
          name: offer.name,
          description: offer.description || null,
          requirements: offer.requirements || null,
          goals: []
        });
      } else if (offer.provider === "me") {
        const original = {
          id: offer.sourceId,
          name: offer.name,
          description: offer.description || null,
          requirements: offer.requirements || null,
          goals: Array.isArray(offer.goals) ? offer.goals : []
        };
        // Keep advertiser terms in their original wording; do not show unreliable machine translations.
        setSelectedOfferDetails(original);
      } else {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const session = data?.session;
      if (sessionError || !session?.access_token) throw new Error(t("انتهت جلسة الدخول. سجّل الدخول مجدداً."));
      const response = await fetch(`/api/offerwall-offer/${encodeURIComponent(offer.sourceId || offer.id.replace(/^gg:/, ""))}?locale=${encodeURIComponent(locale)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || t("تعذر تحميل متطلبات هذا العرض."));
      setSelectedOfferDetails(result.offer || null);
      }
    } catch (err) {
      setDetailError(err.message || "تعذر تحميل تفاصيل العرض.");
    } finally {
      setDetailLoading(false);
    }
  }, [t, locale]);

  const submitTaskProof = useCallback(async () => {
    if (!selectedOffer || selectedOffer.kind !== "tasks") return;
    setTaskSubmitting(true);
    setTaskSubmitMessage("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (sessionError || !token) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجدداً.");
      const form = new FormData();
      form.set("taskId", String(selectedOffer.taskId || selectedOffer.sourceId));
      form.set("taskName", selectedOffer.name);
      const proofType = String(selectedOffer.proofType || "Text").toLowerCase();
      form.set("proofType", proofType === "image" ? "image" : "text");
      if (proofType === "image") {
        if (!taskProofImage) throw new Error("أرفق صورة الإثبات أولاً.");
        form.set("proofImage", taskProofImage);
      } else {
        if (!taskProof.trim()) throw new Error("اكتب الإثبات المطلوب أولاً.");
        form.set("proof", taskProof.trim());
      }
      const response = await fetch("/api/offerwall-me/task-submit", {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || "تعذر إرسال الإثبات.");
      setTaskSubmitMessage(result.message || "تم إرسال الإثبات بنجاح.");
      setTaskProof("");
      setTaskProofImage(null);
    } catch (error) {
      setTaskSubmitMessage(error.message || "حدث خطأ أثناء إرسال الإثبات.");
    } finally {
      setTaskSubmitting(false);
    }
  }, [selectedOffer, taskProof, taskProofImage]);

  const loadMyOffers = useCallback(async () => {
    setMyOffersLoading(true);
    setMyOffersError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const session = data?.session;
      if (sessionError || !session?.user || !session?.access_token) {
        router.replace("/login");
        return;
      }
      const { data: rows, error: queryError } = await supabase
        .from("offer_completion_tracking")
        .select("id, offer_id, goal_id, offer_name, status, points, started_at, confirmed_at, provider")
        .eq("user_id", session.user.id)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setMyOffers(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setMyOffersError(err.message || "تعذر تحميل عروضك ومهامك.");
    } finally {
      setMyOffersLoading(false);
    }
  }, [router]);

  const groupedMyOffers = useMemo(() => {
    const groups = new Map();
    for (const row of myOffers) {
      const key = `${row.provider}:${row.offer_id || row.offer_name}`;
      const current = groups.get(key) || {
        ...row, rows: [], completedGoalIds: [], pointsTotal: 0,
        started_at: row.started_at
      };
      current.rows.push(row);
      current.pointsTotal += Number(row.points) || 0;
      if (row.goal_id && row.status === "completed") current.completedGoalIds.push(String(row.goal_id));
      if (row.started_at && (!current.started_at || row.started_at < current.started_at)) current.started_at = row.started_at;
      if (row.status === "completed") current.status = "completed";
      else if (row.status === "reversed" && current.status !== "completed") current.status = "reversed";
      else if (row.status === "rejected" && !["completed", "reversed"].includes(current.status)) current.status = "rejected";
      groups.set(key, current);
    }
    return Array.from(groups.values()).map((item) => ({
      ...item, completedGoalIds: [...new Set(item.completedGoalIds)]
    }));
  }, [myOffers]);

  const openTrackedOffer = useCallback((item) => {
    const current = offers.find((offer) =>
      offer.provider === item.provider && String(offer.sourceId || "") === String(item.offer_id || "")
    );
    const tracked = current || {
      id: `${item.provider}:${item.offer_id || item.id}`,
      provider: item.provider,
      sourceId: item.offer_id,
      name: item.offer_name,
      reward: item.pointsTotal || item.points || 0,
      kind: "offers",
      goals: [],
      launchUrl: null,
      tracked: true
    };
    setSelectedCompletedGoalIds(item.completedGoalIds || []);
    openOfferDetails({ ...tracked, tracked: true });
  }, [offers, openOfferDetails]);

  const loadOffers = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const session = data?.session;
      if (sessionError || !session?.user || !session?.access_token) {
        router.replace("/login");
        return;
      }
      const response = await fetch("/api/offerwall-unified", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.error || "تعذر تحميل العروض.");
      setOffers(Array.isArray(result.offers) ? result.offers : []);
      setCounts(result.counts && typeof result.counts === "object" ? result.counts : {});
      setModuleStatus(result.moduleStatus && typeof result.moduleStatus === "object" ? result.moduleStatus : {});
    } catch (err) {
      setError(err.message || "حدث خطأ أثناء تحميل العروض.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { loadOffers(); }, [loadOffers]);

  const visibleOffers = useMemo(() => offers.filter((offer) => {
    const categoryMatch = activeCategory === "all" || categoryFor(offer) === activeCategory;
    const query = search.trim().toLowerCase();
    const searchMatch = !query || `${offer.name || ""} ${offer.requirements || ""}`.toLowerCase().includes(query);
    return categoryMatch && searchMatch;
  }), [offers, activeCategory, search]);

  return (
    <main className="container offers-page" style={{ paddingTop: "22px" }}>
      <div className="offers-topline">
        <Link href="/dashboard" className="offers-back">← لوحة المستخدم</Link>
        <span className="offers-live"><i /> عروض متاحة الآن</span>
      </div>

      <section className="offers-hero">
        <div className="offers-hero-copy">
          <span className="offers-eyebrow">DZ REWARDS · مركز المكافآت</span>
          <h1>اكتشف العروض،<br /><em>واجمع نقاطك.</em></h1>
          <p>اختر المهمة المناسبة لك، اقرأ شروطها، وأكملها لتحصل على نقاط تُضاف إلى محفظتك بعد تأكيد الشريك.</p>
          <div className="offers-trust"><span>✓</span> مكافآتك تُسجّل مباشرة في رصيد DZ Rewards بعد التحقق</div>
        </div>
        <div className="offers-hero-art" aria-hidden="true">
          <div className="offers-orbit orbit-one" />
          <div className="offers-orbit orbit-two" />
          <div className="offers-gift">✦</div>
          <span className="offers-spark spark-one">✧</span>
          <span className="offers-spark spark-two">✦</span>
        </div>
      </section>

      <section className="offerwall-ad-band offerwall-offers-banner" aria-label="إعلان"><OfferwallBanner size="468x60" /></section>
      <div className="offerwall-ad-side offerwall-skyscraper" aria-label="إعلان"><OfferwallBanner size="160x600" /></div>

      <section className="offers-content">
        <div className="offers-section-head">
          <div><span className="offers-eyebrow">اختر فرصتك</span><h2>العروض المتاحة</h2><p>العروض والمكافآت تختلف حسب بلدك وجهازك وشروط كل مهمة.</p></div>
          <button className="offers-refresh" onClick={() => loadOffers(true)} disabled={loading || refreshing}>
            {refreshing ? "جارٍ التحديث..." : "↻ تحديث العروض"}
          </button>
        </div>

        <div className="offers-view-tabs" role="tablist" aria-label="أقسام العروض">
          <button type="button" role="tab" aria-selected={activeView === "available"} className={activeView === "available" ? "active" : ""} onClick={() => setActiveView("available")}>العروض المتاحة</button>
          <button type="button" role="tab" aria-selected={activeView === "mine"} className={activeView === "mine" ? "active" : ""} onClick={() => { setActiveView("mine"); loadMyOffers(); }}>عروضي ومهامي <span>{groupedMyOffers.length}</span></button>
        </div>
        {activeView === "available" ? (
          <>
                  <div className="offers-toolbar">
                    <div className="offers-category-counts" role="group" aria-label="تصفية العروض حسب القسم">
                      {categories.map((category) => {
                        const amount = category.id === "all" ? offers.length : Number(counts[category.id] || 0);
                        return (
                          <button
                            key={category.id}
                            type="button"
                            className={`offers-count-button ${activeCategory === category.id ? "active" : ""}`}
                            onClick={() => setActiveCategory(category.id)}
                            aria-pressed={activeCategory === category.id}
                          >
                            <span className="offers-count-icon" aria-hidden="true">{category.icon}</span>
                            <strong>{amount.toLocaleString("en-US")}</strong>
                            <span className="offers-count-label">{category.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <label className="offers-search">
                      <span>⌕</span>
                      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن عرض..." aria-label="ابحث عن عرض" />
                    </label>
                  </div>
          
                  <div className="offerwall-inline-ad" aria-label="إعلان"><OfferwallBanner size="300x250" /></div>
                  {loading ? (
                    <div className="offers-state"><div className="offers-loader" /><strong>نجهّز أفضل العروض لك</strong><p>لحظات فقط، نقوم بجلب المهام المتاحة لجهازك وبلدك.</p></div>
                  ) : error ? (
                    <div className="offers-state offers-error"><strong>لم نتمكن من تحميل العروض</strong><p>{error}</p><button className="btn" onClick={() => loadOffers()}>إعادة المحاولة</button></div>
                  ) : visibleOffers.length === 0 ? (
                    <div className="offers-state"><div className="offers-empty-icon">✧</div><strong>{offers.length ? "لا توجد نتائج مطابقة" : "لا توجد عروض متاحة حالياً"}</strong><p>{offers.length ? "جرّب تصنيفاً آخر أو غيّر عبارة البحث." : "قد تختلف النتائج حسب البلد والجهاز وتفعيل كل قسم لدى مزود الخدمة."}</p></div>
                  ) : (
                    <div className="offers-grid">
                      {visibleOffers.map((offer) => (
                        <article className="offer-card" key={offer.id}>
                          <div className="offer-card-top">
                            {offer.image ? <img className="offer-card-image" src={offer.image} alt={displayOfferName(offer.name)} loading="lazy" referrerPolicy="no-referrer" /> : <div className="offer-icon">{categoryFor(offer) === "games" ? "🎮" : categoryFor(offer) === "surveys" ? "📝" : categoryFor(offer) === "apps" ? "📱" : "⚡"}</div>}
                            <span className="offer-available"><i /> متاح</span>
                          </div>
                          <h3 dir="auto">{displayOfferName(offer.name)}</h3>
          
                          <div className="offer-card-bottom">
                            <div className="offer-reward"><strong>{offer.rewardIsVariable ? "مكافأة متغيرة" : `${formatPoints(offer.reward)} نقطة`}</strong></div>
                            <button className="offer-start" type="button" onClick={() => openOfferDetails(offer)}>{t("عرض التفاصيل")} <span>＋</span></button>
                          </div>
                          {offer.rewardIsVariable ? <small className="offer-variable-note">{t("قد تختلف المكافأة حسب مراحل الإنجاز.")}</small> : null}
                        </article>
                      ))}
                    </div>
                  )}
                  {!loading && !error && offers.length > 0 ? <p className="offers-count">تعرض DZ Rewards {visibleOffers.length} من أصل {offers.length} {t("عرض متاح")} لحسابك.</p> : null}
          </>
        ) : (
          <section className="my-offers-panel" aria-label="عروضي ومهامي">
            <div className="my-offers-heading">
              <div><h3>عروضي ومهامي</h3><p>العروض التي بدأت بها وحالة تأكيدها من الشريك.</p></div>
              <button type="button" onClick={loadMyOffers} disabled={myOffersLoading}>{myOffersLoading ? "جارٍ التحديث..." : "↻ تحديث"}</button>
            </div>
            {myOffersLoading ? <div className="offers-state"><div className="offers-loader" /><strong>جارٍ تحميل سجل عروضك</strong></div> :
              myOffersError ? <div className="offers-state offers-error"><p>{myOffersError}</p><button className="btn" onClick={loadMyOffers}>إعادة المحاولة</button></div> :
              groupedMyOffers.length === 0 ? <div className="offers-state"><div className="offers-empty-icon">✧</div><strong>لم تبدأ أي عرض بعد</strong><p>عندما تبدأ عرضاً من القائمة، سيظهر هنا لمتابعة حالته.</p><button className="btn" onClick={() => setActiveView("available")}>استكشاف العروض</button></div> :
              <div className="my-offers-list">
                {groupedMyOffers.map((item) => {
                  const linkedOffer = offers.find((offer) => offer.provider === item.provider && String(offer.sourceId || "") === String(item.offer_id || ""));
                  const progressCount = item.completedGoalIds.length;
                  const totalGoals = Array.isArray(linkedOffer?.goals) ? linkedOffer.goals.length : 0;
                  // Multi-stage offers are complete only after every stage has a trusted goalId confirmation.
                  const overallStatus = totalGoals > 0
                    ? (progressCount >= totalGoals ? "completed" : item.status === "rejected" ? "rejected" : item.status === "reversed" ? "reversed" : "pending")
                    : item.status;
                  const status = overallStatus === "completed" ? { label: "مكتمل ومؤكد", className: "complete" } :
                    overallStatus === "rejected" ? { label: "مرفوض", className: "rejected" } :
                    overallStatus === "reversed" ? { label: "تم استرجاع المكافأة", className: "reversed" } :
                    { label: "قيد التنفيذ / انتظار التأكيد", className: "pending" };
                  return <button type="button" className="my-offer-row my-offer-row-button my-offer-card" key={item.provider + ":" + (item.offer_id || item.offer_name)} onClick={() => openTrackedOffer(item)}>
                    <span className="my-offer-art">
                      {linkedOffer?.image ? <img src={linkedOffer.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{categoryFor(linkedOffer || {kind:"offers",name:item.offer_name}) === "games" ? "🎮" : "✦"}</span>}
                    </span>
                    <span className="my-offer-content">
                      <span className="my-offer-title-line"><strong dir="auto">{displayOfferName(item.offer_name)}</strong><span className={"my-offer-status " + status.className}>{status.label}</span></span>
                      <small>{item.provider === "me" ? "عرض شريك المكافآت" : "عرض مكافآت"} · بدأ في {item.started_at ? new Date(item.started_at).toLocaleDateString(locale === "ar" ? "ar-DZ" : undefined) : "—"}</small>
                      {linkedOffer?.description ? <span className="my-offer-description" dir="auto">{linkedOffer.description}</span> : null}
                      <span className="my-offer-progress-line">
                        <span>{progressCount ? progressCount + (totalGoals ? " من " + totalGoals : "") + " مرحلة مؤكدة" : "لم تُؤكد أي مرحلة بعد"}</span>
                        <span className="my-offer-earned">{Number(item.pointsTotal) > 0 ? "+" + formatPoints(item.pointsTotal) + " نقطة" : "بانتظار المكافأة"}</span>
                      </span>
                      {totalGoals > 0 ? <span className="my-offer-progress-track"><i style={{width: Math.min(100, progressCount / totalGoals * 100) + "%"}} /></span> : null}
                      <span className="my-offer-details-link">عرض التفاصيل والمراحل <b>←</b></span>
                    </span>
                  </button>;
                })}
              </div>}
            <p className="my-offers-footnote">تتغير الحالة بعد وصول تأكيد موثوق من الشريك. المراحل الفردية لا تُشطب إلا إذا أرسل الشريك تأكيداً يحدد المرحلة نفسها.</p>
          </section>
        )}
      </section>


      {selectedOffer ? (
        <div className="offer-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedOffer(null);
        }}>
          <section className="offer-modal" role="dialog" aria-modal="true" aria-labelledby="offer-modal-title">
            <button className="offer-modal-close" type="button" onClick={() => setSelectedOffer(null)} aria-label="إغلاق">×</button>
            <div className="offer-modal-brand">
              {selectedOffer.image ? <img className="offer-modal-image" src={selectedOffer.image} alt={displayOfferName(selectedOffer.name)} referrerPolicy="no-referrer" /> : <div className="offer-modal-icon">{categoryFor(selectedOffer) === "games" ? "🎮" : categoryFor(selectedOffer) === "surveys" ? "📝" : categoryFor(selectedOffer) === "apps" ? "📱" : "⚡"}</div>}
              <span className="offers-live"><i /> {t("عرض متاح")}</span>
            </div>
            <h2 id="offer-modal-title" dir="auto">{displayOfferName(selectedOffer.name)}</h2>
            <p className="offer-modal-intro">{t("أكمل متطلبات العرض لدى الشريك لتحصل على مكافأتك بعد التحقق من الإنجاز.")}</p>
            <div className="offer-modal-reward"><span>{t("مكافأتك بعد خصم حصة المنصة")}</span><strong>{selectedOffer.rewardIsVariable ? "مكافأة متغيرة" : `${formatPoints(selectedOffer.reward)} نقطة`}</strong></div>
            <div className="offer-modal-section">
              <h3>{t("شروط إتمام العرض")}</h3>
              {detailLoading ? <p>{t("جارٍ تحميل المتطلبات الأصلية من مزود العرض...")}</p> : detailError ? <p role="alert">{detailError}</p> : (
                <>
                  {selectedOfferDetails?.description ? (
                    <section className="offer-terms-group">
                      <h4>{t("وصف العرض")}</h4>
                      <div className="offer-terms-copy" dir="auto">{selectedOfferDetails.description}</div>
                    </section>
                  ) : null}
                  {selectedOfferDetails?.requirements && selectedOfferDetails.requirements.trim() !== selectedOfferDetails?.description?.trim() ? (
                    <section className="offer-terms-group">
                      <h4>{t("شروط إتمام العرض")}</h4>
                      <div className="offer-terms-copy" dir="auto">{selectedOfferDetails.requirements}</div>
                    </section>
                  ) : null}
                  {Array.isArray(selectedOfferDetails?.goals) && selectedOfferDetails.goals.length > 0 ? (
                    <section className="offer-terms-group">
                      {selectedOffer.tracked ? <div className="offer-progress-summary"><strong>{selectedCompletedGoalIds.length} / {selectedOfferDetails.goals.length}</strong><span>مراحل مؤكدة من الشريك</span><i><b style={{width: Math.min(100, selectedCompletedGoalIds.length / selectedOfferDetails.goals.length * 100) + "%"}} /></i></div> : null}
                      <h4>{t("مراحل المكافآت")}</h4>
                      <ol className="offer-goals-list">
                        {selectedOfferDetails.goals.map((goal, index) => {
                          const goalCompleted = Boolean(goal.goalId) && selectedCompletedGoalIds.includes(String(goal.goalId));
                          return (
                            <li key={goal.goalId || index} className={goalCompleted ? "is-complete" : ""}>
                              <span className={"offer-goal-copy " + (goalCompleted ? "is-complete" : "")} dir="auto">
                                {goalCompleted ? "✓ " : ""}{goal.description || t("مرحلة إنجاز")}
                              </span>
                              <span className="offer-goal-meta">
                                {Number.isFinite(Number(goal.reward)) && Number(goal.reward) > 0 ? <strong>{formatPoints(goal.reward)} {t("نقطة")}</strong> : null}
                                <small>{goalCompleted ? "مكتملة ومؤكدة" : goal.optional ? t("مرحلة إضافية اختيارية") : t("مرحلة مطلوبة")}</small>
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  ) : null}
                  {!selectedOfferDetails?.description && !selectedOfferDetails?.requirements && !(selectedOfferDetails?.goals?.length) ? (
                    <p dir="auto">{t("لم يرسل المعلن متطلبات تفصيلية لهذا العرض. راجع تعليمات صفحة الشريك قبل تنفيذ أي خطوة، ولا تبدأ إذا لم تكن الشروط واضحة.")}</p>
                  ) : null}
                </>
              )}
            </div>
            <div className="offer-modal-steps">
              <h3>{t("كيف تحصل على المكافأة؟")}</h3>
              <div><b>1</b><span>{t("اقرأ المتطلبات الأصلية المعروضة أعلاه وتأكد من أنها واضحة ومناسبة لك.")}</span></div>
              <div><b>2</b><span>{t("اضغط «ابدأ العرض» واتبع التعليمات لدى الشريك.")}</span></div>
              <div><b>3</b><span>{t("انتظر تأكيد الشريك؛ بعدها تُضاف النقاط إلى محفظتك.")}</span></div>
            </div>
            {selectedOffer.rewardIsVariable ? <p className="offer-modal-note">{t("قد تختلف المكافأة حسب مراحل الإنجاز التي يعتمدها الشريك.")}</p> : null}
            {selectedOffer.provider === "api" && !selectedOffer.tracked ? (
              <a className="offer-modal-launch" href={selectedOffer.launchUrl} target="_blank" rel="noopener noreferrer">
                ابدأ العرض لدى الشريك <span>↗</span>
              </a>
            ) : selectedOffer.kind === "tasks" ? (
              <div className="offer-terms-group">
                {selectedOffer.hasUrl && selectedOffer.launchUrl ? <a className="offer-modal-launch" href={selectedOffer.launchUrl} target="_blank" rel="noopener noreferrer">افتح صفحة المهمة <span>↗</span></a> : null}
                <h3>إرسال إثبات إتمام المهمة</h3>
                {selectedOffer.proofText ? <p dir="auto">{selectedOffer.proofText}</p> : null}
                {String(selectedOffer.proofType || "Text").toLowerCase() === "image" ? (
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setTaskProofImage(event.target.files?.[0] || null)} />
                ) : (
                  <textarea value={taskProof} onChange={(event) => setTaskProof(event.target.value)} maxLength={4000} placeholder="اكتب إثبات إتمام المهمة هنا..." />
                )}
                <button className="offer-modal-launch" type="button" onClick={submitTaskProof} disabled={taskSubmitting}>
                  {taskSubmitting ? "جارٍ إرسال الإثبات..." : "إرسال الإثبات"}
                </button>
                {taskSubmitMessage ? <p role="status">{taskSubmitMessage}</p> : null}
              </div>
            ) : selectedOffer.tracked ? (
              <>
                {selectedOffer.launchUrl || selectedOffer.clickUrl ? (
                  <a
                    className="offer-modal-launch"
                    href={selectedOffer.launchUrl || selectedOffer.clickUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("ابدأ العرض لدى الشريك")} <span>↗</span>
                  </a>
                ) : (
                  <p className="offer-modal-note">رابط هذا العرض غير متاح حالياً لدى الشريك. حدّث قائمة العروض للتحقق من توفره مجدداً.</p>
                )}
                <p className="offer-modal-note">هذا عرض بدأته سابقاً. يمكنك فتح صفحة الشريك لمتابعة العرض، وتظهر علامة الإنجاز على المراحل التي أكدها الشريك فقط.</p>
              </>
            ) : (
              <a className="offer-modal-launch" href={selectedOffer.launchUrl || selectedOffer.clickUrl} target="_blank" rel="noopener noreferrer">{t("ابدأ العرض")} <span>↗</span></a>
            )}
            <p className="offer-modal-footnote">{t("لا تُضاف المكافأة لمجرد فتح الرابط. يجب إكمال المهمة وقبولها من الشريك.")}</p>
          </section>
        </div>
      ) : null}

      <section className="offers-how">
        <div><span className="offers-eyebrow">كيف تعمل المكافآت؟</span><h2>ثلاث خطوات بسيطة</h2></div>
        <div className="offers-steps">
          <article><b>01</b><strong>اختر العرض</strong><p>اقرأ المتطلبات والمدة والشروط قبل البدء.</p></article>
          <article><b>02</b><strong>أكمل المهمة</strong><p>استخدم نفس الجهاز والحساب واتبع تعليمات المعلن.</p></article>
          <article><b>03</b><strong>استلم نقاطك</strong><p>بعد تأكيد الشريك، تُضاف المكافأة إلى محفظتك في DZ Rewards.</p></article>
        </div>
      </section>

      <div className="offers-note"><span>ⓘ</span><p>لا تستخدم VPN أو حسابات متعددة للتحايل على شروط العروض. قد يتأخر تأكيد بعض المهام، ولا تُضاف المكافآت إلا بعد وصول إشعار موثّق من الشريك.</p></div>

      <footer className="site-footer">
        <h2>DZ REWARDS</h2><p>{t("منصة المكافآت الرقمية الجزائرية")}</p>
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "15px", marginTop: "15px" }}>
          <Link href="/about">{t("من نحن")}</Link><Link href="/contact">{t("اتصل بنا")}</Link><Link href="/privacy">{t("سياسة الخصوصية")}</Link><Link href="/terms">{t("شروط الاستخدام")}</Link>
        </div>
        <p style={{ marginTop: "20px" }}>DZ Rewards © 2026 — جميع الحقوق محفوظة</p>
      </footer>
    </main>
  );
}
