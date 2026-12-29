"use client";

import Link from "next/link";
import { useLocale } from "../../components/LocaleProvider";

const taskCards = [
  { id: "daily-login", icon: "📅", title: "تسجيل الدخول اليومي", description: "افتح حسابك مرة واحدة كل يوم.", reward: "+100", tag: "يومي" },
  { id: "share-site", icon: "📣", title: "شارك الموقع", description: "شارك رابط DZ Rewards مع أصدقائك.", reward: "+500", tag: "مهمة مشاركة" },
  { id: "invite-friend", icon: "👥", title: "دعوة صديق", description: "ادعُ صديقاً وسجّله عبر رابط الإحالة الخاص بك.", reward: "+1,000", tag: "إحالة مؤهلة" },
  { id: "watch-ad", icon: "▶️", title: "مشاهدة إعلان", description: "شاهد إعلاناً مؤهلاً عند توفر مزود إعلانات يدعم التحقق.", reward: "+50", tag: "إعلان" },
];

export default function TasksPage() {
  const { t } = useLocale();
  return (
    <main className="container dz-tasks-page">
      <section className="dz-tasks-hero">
        <div className="dz-tasks-hero-icon">☑</div>
        <div>
          <span className="dz-tasks-kicker">DZ REWARDS · DAILY TASKS</span>
          <h1>{t("المهام اليومية")}</h1>
          <p>{t("أنجز المهام البسيطة وتابع فرص الحصول على نقاط إضافية.")}</p>
        </div>
      </section>

      <div className="dz-tasks-tabs" aria-label="حالات المهام">
        <span className="is-active">المهام المتاحة</span>
        <span>مهامي</span>
        <span>المكتملة</span>
      </div>

      <section className="dz-tasks-notice">
        <span className="dz-tasks-notice-icon">ⓘ</span>
        <div>
          <strong>المهام قيد التجهيز</strong>
          <p>ستظهر المهام التي تعتمدها الإدارة هنا. لن تُضاف أي نقاط إلا بعد التحقق من إنجاز المهمة.</p>
        </div>
      </section>

      <section className="dz-task-list">
        {taskCards.map((task) => (
          <article className="dz-task-card" key={task.id}>
            <div className="dz-task-icon" aria-hidden="true">{task.icon}</div>
            <div className="dz-task-copy">
              <span className="dz-task-tag">{task.tag}</span>
              <h2>{task.title}</h2>
              <p>{task.description}</p>
              <small>بانتظار تفعيل المهمة من الإدارة</small>
            </div>
            <div className="dz-task-side">
              <strong>{task.reward} <small>نقطة</small></strong>
              <span className="dz-task-disabled">قريباً</span>
            </div>
          </article>
        ))}
      </section>

      <section className="dz-tasks-footer">
        <h2>هل تريد جمع نقاط الآن؟</h2>
        <p>يمكنك استكشاف العروض المتاحة والمشاركة فيها وفق شروط كل عرض.</p>
        <Link href="/offers" className="btn">استكشاف العروض</Link>
      </section>
    </main>
  );
}
