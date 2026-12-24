
export const metadata = {
  title: "اتصل بنا | DZ Rewards",
  description: "تواصل مع فريق دعم DZ Rewards."
};

export default function ContactPage() {
  return (
    <main dir="rtl" style={{
      minHeight: "100vh",
      background: "#050b09",
      color: "#f5f5f5",
      padding: "35px 20px",
      fontFamily: "Arial, sans-serif"
    }}>
      <div style={{ maxWidth: "800px", margin: "auto" }}>
        <a href="/" style={{
          color: "#d9b957",
          textDecoration: "none",
          fontWeight: "bold",
          fontSize: "24px"
        }}>
          DZ REWARDS
        </a>

        <section style={{
          background: "#101d17",
          border: "1px solid #30483c",
          borderRadius: "18px",
          padding: "30px",
          marginTop: "35px",
          lineHeight: "2"
        }}>
          <h1 style={{ color: "#dfc36d" }}>
            اتصل بنا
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
          <p>
            يمكنك مراسلتنا على:
          </p>

          <p style={{
            color: "#dfc36d",
            direction: "ltr",
            textAlign: "right",
            fontWeight: "bold"
          }}>
            [soufainedz48@gmail.com]
          </p>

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
