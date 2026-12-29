
export const metadata = {
  title: "من نحن | DZ Rewards",
  description: "تعرف على منصة DZ Rewards الجزائرية."
};

export default function AboutPage() {
  return (
    <main dir="rtl" style={{
      minHeight: "100vh",
      background: "#070c0a",
      color: "#f5f5f5",
      padding: "35px 20px",
      fontFamily: "'Cairo', sans-serif"
    }}>
      <div style={{ maxWidth: "800px", margin: "auto" }}>
        <a href="/" aria-label="العودة إلى الرئيسية" style={{ display: "inline-flex", alignItems: "center" }}>
          <img src="/brand/dz-rewards-logo.svg" alt="شعار المنصة" style={{ width: 76, height: 76, objectFit: "contain" }} />
        </a>

        <section style={{
          background: "#101a15",
          border: "1px solid rgba(125, 165, 143, .22)",
          borderRadius: "18px",
          padding: "30px",
          marginTop: "35px",
          lineHeight: "2"
        }}>
          <h1 style={{ color: "#dfc36d" }}>
            من نحن
          </h1>

          <h2>ما هي DZ Rewards؟</h2>
          <p>
            DZ Rewards منصة رقمية جزائرية قيد التطوير،
            تهدف إلى جمع فرص المشاركة في الألعاب
            والاستطلاعات والعروض الرقمية في مكان واحد.
          </p>

          <h2>رؤيتنا</h2>
          <p>
            نسعى إلى بناء منصة سهلة الاستخدام وشفافة،
            تتيح للمستخدمين اكتشاف الأنشطة الرقمية
            ومعرفة شروط كل نشاط قبل المشاركة فيه.
          </p>

          <h2>مرحلة الإطلاق</h2>
          <p>
            المنصة حالياً في مرحلة الإعداد والتجربة.
            بعض الخدمات والعروض ونظام المكافآت والسحب
            لم يتم تفعيلها بعد.
          </p>

          <p>
            لن يتم اعتبار أي مكافأة مستحقة إلا بعد
            التحقق من النشاط وتأكيده وفق شروطه.
          </p>
        </section>

        <p style={{
          textAlign: "center",
          color: "#89968e",
          marginTop: "30px"
        }}>
          © 2026 DZ Rewards — جميع الحقوق محفوظة
        </p>
      </div>
    </main>
  );
}
