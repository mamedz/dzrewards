"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";
import AdBlockGuard from "../../components/AdBlockGuard";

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

const previewOffers = [
  { id: "demo-app", name: "تجربة تطبيق تجريبي", category: "apps", requirements: "مثال توضيحي لطريقة عرض مهام التطبيقات. لا يوجد تثبيت أو تتبع أو مكافأة فعلية.", reward: 500 },
  { id: "demo-game", name: "تجربة لعبة تجريبية", category: "games", requirements: "بطاقة تجريبية لشرح خطوات مهام الألعاب. لا توجد لعبة مرتبطة بهذا العرض.", reward: 1500 },
  { id: "demo-survey", name: "إكمال استطلاع قصير", category: "surveys", requirements: "مثال توضيحي لاستطلاع رأي. لا ترسل أي بيانات شخصية؛ العرض غير قابل للإكمال.", reward: 300 }
];

const arabicOfferNames = {
  "ClickTray: Auto Clicker & AFK Tool": "ClickTray: أداة النقر التلقائي والعمل في الخلفية",
};

function displayOfferName(name) {
  return arabicOfferNames[name] || name;
}

function formatPoints(value) {
  const amount = Number(value ?? NaN);
  if (!Number.isFinite(amount)) return "—";
  return "+" + amount.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

export default function OffersPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const isPreview = isPreviewAuthDisabled;

  const loadOffers = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError("");
    if (isPreview) {
      setOffers(previewOffers);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const session = data?.session;
      if (sessionError || !session?.user || !session?.access_token) {
        router.replace("/login");
        return;
      }
      const response = await fetch("/api/offerwall-offers", {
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
  }, [router, isPreview]);

  useEffect(() => { loadOffers(); }, [loadOffers]);

  const visibleOffers = useMemo(() => offers.filter((offer) => {
    const categoryMatch = activeCategory === "all" || categoryFor(offer) === activeCategory;
    const query = search.trim().toLowerCase();
    const searchMatch = !query || `${offer.name || ""} ${offer.requirements || ""}`.toLowerCase().includes(query);
    return categoryMatch && searchMatch;
  }), [offers, activeCategory, search]);

  return (
    <main className="container offers-page offers-showcase" style={{ paddingTop: "22px" }}>
      <div className="offers-topline">
        <Link href="/dashboard" className="offers-back">← لوحة المستخدم</Link>
        <span className="offers-live"><i /> {isPreview ? "معاينة تجريبية" : "عروض متاحة الآن"}</span>
      </div>

      <section className="offers-hero offers-hero-showcase">
        <div className="offers-hero-copy">
          <span className="offers-eyebrow">DZ REWARDS · مركز المكافآت</span>
          <h1>العروض<br /><em>واجمع نقاطك مجاناً.</em></h1>
          <p>{isPreview ? "استكشف شكل مركز العروض. جميع البطاقات أدناه تجريبية ولا تمنح نقاطاً." : "اختر المهمة المناسبة لك، اقرأ شروطها، وأكملها لتحصل على نقاط تُضاف إلى محفظتك بعد تأكيد الشريك."}</p>
          <div className="offers-trust"><span>✓</span> مكافآتك تُسجّل مباشرة في رصيد DZ Rewards بعد التحقق</div>
        </div>
        <div className="offers-hero-art" aria-hidden="true">
          <div className="offers-orbit orbit-one" />
          <div className="offers-orbit orbit-two" />
          <div className="offers-gift">🏆</div>
          <span className="offers-spark spark-one">✧</span>
          <span className="offers-spark spark-two">✦</span>
        </div>
      </section>

      <section className="offers-content">
        {!isPreview ? <AdBlockGuard /> : <div className="offers-note" role="status"><span>ⓘ</span><p>وضع معاينة — هذه عروض وهمية للعرض فقط. لا توجد مهام حقيقية، ولا تُضاف نقاط، ولا يتم الاتصال بالشركاء.</p></div> }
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
          <div className="offers-grid offers-list-showcase">
            {visibleOffers.map((offer) => (
              <article className="offer-card offer-card-showcase" key={offer.id}>
                <div className="offer-card-top offer-card-top-showcase">
                  <div className="offer-icon">{categoryFor(offer) === "games" ? "🎮" : categoryFor(offer) === "surveys" ? "📝" : categoryFor(offer) === "apps" ? "📱" : "⚡"}</div>
                  <span className="offer-available"><i /> {isPreview ? "تجريبي" : "متاح"}</span>
                </div>
                <h3 dir="auto">{displayOfferName(offer.name)}</h3>
                <div className="offer-requirements-wrap"><span className="offer-requirements-label">شروط المعلن (باللغة الأصلية)</span><p className="offer-requirements" dir="auto">{offer.requirements || "اطّلع على تفاصيل العرض وشروط إكماله لدى الشريك."}</p><small className="offer-requirements-hint">يُرجى قراءة الشروط كما كتبها المعلن قبل بدء العرض لضمان احتساب المكافأة.</small></div>
                <div className="offer-card-bottom">
                  <div className="offer-reward"><strong>{formatPoints(offer.reward)}</strong><span>نقطة</span></div>
                  <button className="offer-start" type="button" onClick={() => setSelectedOffer(offer)}>{isPreview ? "بدء العرض (معاينة فقط)" : "عرض التفاصيل"} <span>{isPreview ? "🔒" : "＋"}</span></button>
                </div>
                {offer.rewardIsVariable ? <small className="offer-variable-note">قد تختلف المكافأة حسب مراحل الإنجاز.</small> : null}
              </article>
            ))}
          </div>
        )}
        {!loading && !error && offers.length > 0 ? <p className="offers-count">تعرض DZ Rewards {visibleOffers.length} من أصل {offers.length} عرض متاح لحسابك.</p> : null}
      </section>


      {selectedOffer ? (
        <div className="offer-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedOffer(null);
        }}>
          <section className="offer-modal" role="dialog" aria-modal="true" aria-labelledby="offer-modal-title">
            <button className="offer-modal-close" type="button" onClick={() => setSelectedOffer(null)} aria-label="إغلاق">×</button>
            <div className="offer-modal-brand">
              <div className="offer-modal-icon">{categoryFor(selectedOffer) === "games" ? "🎮" : categoryFor(selectedOffer) === "surveys" ? "📝" : categoryFor(selectedOffer) === "apps" ? "📱" : "⚡"}</div>
              <span className="offers-live"><i /> عرض متاح</span>
            </div>
            <h2 id="offer-modal-title" dir="auto">{displayOfferName(selectedOffer.name)}</h2>
            <p className="offer-modal-intro">{isPreview ? "هذه بطاقة تجريبية فقط، ولا يمكن إكمالها أو الحصول على نقاط منها." : "أكمل متطلبات العرض لدى الشريك لتحصل على مكافأتك بعد التحقق من الإنجاز."}</p>
            <div className="offer-modal-reward"><span>مكافأتك</span><strong>{formatPoints(selectedOffer.reward)} نقطة</strong></div>
            <div className="offer-modal-section">
              <h3>متطلبات وشروط العرض</h3>
              <p dir="auto">{selectedOffer.requirements || "راجع تعليمات المعلن بعد فتح العرض، وتأكد من استيفاء جميع شروط الأهلية."}</p>
            </div>
            <div className="offer-modal-steps">
              <h3>كيف تحصل على المكافأة؟</h3>
              <div><b>1</b><span>اقرأ شروط المعلن وتأكد من أن العرض متاح لك.</span></div>
              <div><b>2</b><span>اضغط «ابدأ العرض» واتبع التعليمات لدى الشريك.</span></div>
              <div><b>3</b><span>انتظر تأكيد الشريك؛ بعدها تُضاف النقاط إلى محفظتك.</span></div>
            </div>
            {selectedOffer.rewardIsVariable ? <p className="offer-modal-note">قد تختلف المكافأة حسب مراحل الإنجاز التي يعتمدها الشريك.</p> : null}
            {isPreview ? <button className="offer-modal-launch" type="button" disabled aria-disabled="true">غير متاح في المعاينة</button> : <a className="offer-modal-launch" href={selectedOffer.launchUrl || selectedOffer.clickUrl} target="_blank" rel="noopener noreferrer">ابدأ العرض <span>↗</span></a>}
            <p className="offer-modal-footnote">{isPreview ? "بيانات تجريبية محلية فقط؛ لا يوجد رابط شريك أو تتبع أو مكافأة." : "لا تُضاف المكافأة لمجرد فتح الرابط. يجب إكمال المهمة وقبولها من الشريك."}</p>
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
