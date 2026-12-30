export const metadata = {
  title: "تواصل معنا | DZ Rewards",
  description: "تواصل مع فريق دعم DZ Rewards."
};

export default function ContactPage() {
  const email = "soufainedz48@gmail.com";

  return (
    <main className="container dz-info-page" dir="rtl">
      <section className="card dz-info-card">
        <span className="dz-info-eyebrow">DZ REWARDS / SUPPORT</span>
        <h1>تواصل معنا</h1>
        <p>يسعدنا استقبال استفساراتك وملاحظاتك المتعلقة بالحساب والعروض والمكافآت والسحب.</p>
        <h2>البريد الإلكتروني</h2>
        <p>يمكنك مراسلة فريق الدعم عبر البريد التالي:</p>
        <a className="dz-info-email" href={`mailto:${email}`} dir="ltr">{email}</a>
        <h2>قبل التواصل</h2>
        <p>يرجى وصف المشكلة وإرفاق المعلومات الضرورية لفهمها، مع عدم إرسال كلمة المرور أو رموز التحقق أو بيانات الدفع السرية.</p>
        <p>يمكنك أيضاً استخدام صفحة <a href="/support">الدعم داخل المنصة</a> إذا كنت مسجلاً الدخول.</p>
      </section>
    </main>
  );
}
