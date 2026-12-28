"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

const categories = [
  { id: "all", label: "الكل", icon: "✦" },
  { id: "games", label: "الألعاب", icon: "🎮" },
  { id: "surveys", label: "الاستطلاعات", icon: "📝" },
  { id: "apps", label: "التطبيقات", icon: "📱" },
  { id: "other", label: "مهام أخرى", icon: "⚡" }
];

function categoryFor(offer) {
  const value = `${offer.category || ""} ${offer.type || ""} ${offer.name || ""}`.toLowerCase();
  if (/game|لعب|ألعاب/.test(value)) return "games";
  if (/survey|استطلاع/.test(value)) return "surveys";
  if (/app|install|تطبيق/.test(value)) return "apps";
  return "other";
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [selectedOfferDetails, setSelectedOfferDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [showOriginalTerms, setShowOriginalTerms] = useState(false);
  const openOfferDetails = useCallback(async (offer) => {
    setSelectedOffer(offer);
    setSelectedOfferDetails(null);
    setShowOriginalTerms(false);
    setDetailError("");
    setDetailLoading(true);
    try {
      if (offer.provider === "me") {
        const original = {
          id: offer.sourceId,
          name: offer.name,
          description: offer.description || null,
          requirements: offer.requirements || null,
          goals: Array.isArray(offer.goals) ? offer.goals : []
        };
        let translated = null;
        if (locale !== "en") {
          const { data, error: sessionError } = await supabase.auth.getSession();
          const session = data?.session;
          if (!sessionError && session?.access_token) {
            try {
              const response = await fetch("/api/offerwall-me/translate", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
                body: JSON.stringify({ locale, description: original.description, requirements: original.requirements, goals: original.goals })
              });
              const result = await response.json();
              if (response.ok && result?.translated) translated = result.translated;
            } catch {}
          }
        }
        setSelectedOfferDetails({ ...original, translated });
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

      <section className="offers-content">
        <div className="offers-section-head">
          <div><span className="offers-eyebrow">اختر فرصتك</span><h2>العروض المتاحة</h2><p>العروض والمكافآت تختلف حسب بلدك وجهازك وشروط كل مهمة.</p></div>
          <button className="offers-refresh" onClick={() => loadOffers(true)} disabled={loading || refreshing}>
            {refreshing ? "جارٍ التحديث..." : "↻ تحديث العروض"}
          </button>
        </div>

        <div className="offers-toolbar">
          <div className="offers-tabs" role="tablist" aria-label="تصنيف العروض">
            {categories.map((category) => (
              <button key={category.id} type="button" className={activeCategory === category.id ? "active" : ""} onClick={() => setActiveCategory(category.id)}>
                <span>{category.icon}</span>{category.label}
              </button>
            ))}
          </div>
          <label className="offers-search">
            <span>⌕</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن عرض..." aria-label="ابحث عن عرض" />
          </label>
        </div>

        {loading ? (
          <div className="offers-state"><div className="offers-loader" /><strong>نجهّز أفضل العروض لك</strong><p>لحظات فقط، نقوم بجلب المهام المتاحة لجهازك وبلدك.</p></div>
        ) : error ? (
          <div className="offers-state offers-error"><strong>لم نتمكن من تحميل العروض</strong><p>{error}</p><button className="btn" onClick={() => loadOffers()}>إعادة المحاولة</button></div>
        ) : visibleOffers.length === 0 ? (
          <div className="offers-state"><div className="offers-empty-icon">✧</div><strong>{offers.length ? "لا توجد نتائج مطابقة" : "لا توجد عروض متاحة حالياً"}</strong><p>{offers.length ? "جرّب تصنيفاً آخر أو غيّر عبارة البحث." : "قد تتغير العروض حسب البلد والجهاز. عُد لاحقاً للتحقق من الجديد."}</p></div>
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
                  <div className="offer-reward"><strong>{formatPoints(offer.reward)} نقطة</strong></div>
                  <button className="offer-start" type="button" onClick={() => openOfferDetails(offer)}>{t("عرض التفاصيل")} <span>＋</span></button>
                </div>
                {offer.rewardIsVariable ? <small className="offer-variable-note">{t("قد تختلف المكافأة حسب مراحل الإنجاز.")}</small> : null}
              </article>
            ))}
          </div>
        )}
        {!loading && !error && offers.length > 0 ? <p className="offers-count">تعرض DZ Rewards {visibleOffers.length} من أصل {offers.length} {t("عرض متاح")} لحسابك.</p> : null}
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
            <div className="offer-modal-reward"><span>{t("مكافأتك بعد خصم حصة المنصة")}</span><strong>{formatPoints(selectedOffer.reward)} نقطة</strong></div>
            <div className="offer-modal-section">
              <h3>{t("شروط إتمام العرض")}</h3>
              {detailLoading ? <p>{t("جارٍ تحميل المتطلبات الأصلية من مزود العرض...")}</p> : detailError ? <p role="alert">{detailError}</p> : (
                <>
                  {selectedOfferDetails?.translated?.available ? (
                    <div className="offer-translation-controls">
                      <span>{t("ترجمة آلية للمساعدة؛ النص الأصلي هو المرجع عند تنفيذ العرض.")}</span>
                      <button type="button" onClick={() => setShowOriginalTerms((value) => !value)}>
                        {showOriginalTerms ? t("عرض الترجمة") : t("عرض النص الأصلي")}
                      </button>
                    </div>
                  ) : null}
                  {!selectedOfferDetails?.translated?.available && locale !== "en" ? (
                    <div className="offer-translation-fallback" role="status">
                      تعذرت ترجمة نص المعلن حالياً؛ المعروض أدناه هو النص الأصلي. لا تبدأ العرض قبل فهم جميع الشروط.
                    </div>
                  ) : null}
                  {(showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails)?.description ? (
                    <section className="offer-terms-group">
                      <h4>{t("وصف العرض")}</h4>
                      <div className="offer-terms-copy" dir="auto">{(showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails).description}</div>
                    </section>
                  ) : null}
                  {(showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails)?.requirements ? (
                    <section className="offer-terms-group">
                      <h4>{t("شروط إتمام العرض")}</h4>
                      <div className="offer-terms-copy" dir="auto">{(showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails).requirements}</div>
                    </section>
                  ) : null}
                  {Array.isArray((showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails)?.goals) &&
                   (showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails).goals.length > 0 ? (
                    <section className="offer-terms-group">
                      <h4>{t("مراحل الإنجاز المطلوبة")}</h4>
                    <ol className="offer-goals-list">
                      {(showOriginalTerms ? selectedOfferDetails : selectedOfferDetails?.translated || selectedOfferDetails).goals.map((goal, index) => (
                        <li key={goal.goalId || index}>
                          <span dir="auto">{goal.description || t("مرحلة إنجاز")}</span>
                          {goal.optional ? <small>{t("مرحلة إضافية اختيارية")}</small> : <small>{t("مرحلة مطلوبة")}</small>}
                        </li>
                      ))}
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
            <a className="offer-modal-launch" href={selectedOffer.launchUrl || selectedOffer.clickUrl} target="_blank" rel="noopener noreferrer">{t("ابدأ العرض")} <span>↗</span></a>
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
