
export const metadata = {
  title: "تواصل معنا | DZ Rewards",
  description: "تواصل مع فريق دعم DZ Rewards."
};

export default function ContactPage() {
  const email = "soufainedz48@gmail.com";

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
            تواصل معنا
          </h1>

          <p>
            نرحب بجميع استفساراتكم وملاحظاتكم
            المتعلقة بمنصة DZ Rewards.
          </p>

          <h2>الدعم والمساعدة</h2>
          <p>
            إذا واجهت مشكلة في حسابك أو كان لديك
            استفسار حول استخدام المنصة، يمكنك
            التواصل مع فريق الدعم عبر البريد
            الإلكتروني الرسمي.
          </p>

          <h2>البريد الإلكتروني</h2>
          <p>يمكنك مراسلتنا على:</p>

          <a
            href={`mailto:${email}`}
            style={{
              color: "#dfc36d",
              direction: "ltr",
              display: "inline-block",
              fontWeight: "bold",
              textDecoration: "underline"
            }}
          >
            {email}
          </a>

          <h2>معلومات مهمة</h2>
          <p>
            يرجى توضيح المشكلة بشكل مختصر عند
            التواصل معنا، وعدم إرسال كلمات المرور
            أو رموز التحقق أو المعلومات السرية.
          </p>

          <p>
            سنعمل على الرد على الاستفسارات
            في أقرب وقت ممكن.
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
