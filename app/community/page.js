"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function CommunityPage() {
  const router = useRouter();
  const { t } = useLocale();
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const bottomRef = useRef(null);

  const loadMessages = useCallback(async () => {
    const { data, error } = await supabase
      .from("community_messages")
      .select("id,user_id,message,author_name,avatar_url,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      setNotice(`تعذر تحميل الدردشة: ${error.message}`);
      return;
    }
    setMessages((data || []).reverse());
  }, []);

  useEffect(() => {
    let active = true;
    if (isPreviewAuthDisabled) {
      setNotice("غرفة المجتمع غير متصلة في المعاينة التجريبية؛ لن يتم تحميل أو إرسال رسائل حقيقية.");
      setLoading(false);
      return () => { active = false; };
    }
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data?.user) {
        router.replace("/login");
        return;
      }
      if (!active) return;
      setUser(data.user);
      await loadMessages();
      if (active) setLoading(false);
    }
    init();
    const timer = setInterval(loadMessages, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [router, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function sendMessage(event) {
    event.preventDefault();
    if (isPreviewAuthDisabled) { setNotice("إرسال الرسائل غير مفعّل في المعاينة التجريبية."); return; }
    const clean = draft.trim();
    if (!clean || !user || sending) return;
    if (clean.length > 1000) {
      setNotice("الرسالة طويلة جداً. الحد الأقصى 1000 حرف.");
      return;
    }
    setSending(true);
    setNotice("");
    const { error } = await supabase.from("community_messages").insert({
      user_id: user.id,
      message: clean,
    });
    setSending(false);
    if (error) {
      setNotice(`تعذر إرسال الرسالة: ${error.message}`);
      return;
    }
    setDraft("");
    await loadMessages();
  }

  if (loading) return <main className="container page-shell"><div className="loading-panel">جارٍ تحميل غرفة المجتمع...</div></main>;

  return (
    <main className="container community-page">
      <div className="community-topbar">
        <Link href="/dashboard" className="btn btn-outline">{t("لوحة التحكم")}</Link>
        <Link href="/profile" className="community-profile-link">{t("ملفي الشخصي")}</Link>
      </div>
      <section className="page-heading">
        <span className="eyebrow">DZ REWARDS COMMUNITY</span>
        <h1>{t("غرفة المجتمع")}</h1>
        <p>{t("تواصل مع أعضاء المنصة في غرفة عامة واحدة.")}</p>
      </section>
      <section className="community-card card">
        <div className="community-room-heading">
          <div><span className="community-live-dot" /><strong>{t("الدردشة العامة")}</strong></div>
          <small>{t("آخر 100 رسالة · تحديث تلقائي")}</small>
        </div>
        <div className="community-messages" aria-live="polite">
          {messages.length === 0 ? (
            <div className="community-empty"><span>✦</span><strong>{t("كن أول من يرسل رسالة")}</strong><p>{t("ابدأ الحديث مع مجتمع DZ Rewards.")}</p></div>
          ) : messages.map((item) => {
            const mine = item.user_id === user?.id;
            return (
              <article key={item.id} className={`community-message ${mine ? "mine" : ""}`}>
                {item.avatar_url
                  ? <img className="community-avatar" src={item.avatar_url} alt="" />
                  : <div className="community-avatar community-avatar-fallback">{(item.author_name || "D").slice(0,1).toUpperCase()}</div>}
                <div className="community-message-body">
                  <div className="community-message-meta">
                    <strong>{mine ? t("أنت") : item.author_name}</strong>
                    <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                  <p>{item.message}</p>
                </div>
              </article>
            );
          })}
          <div ref={bottomRef} />
        </div>
        {notice ? <p className="community-notice" role="status">{notice}</p> : null}
        <form className="community-compose" onSubmit={sendMessage}>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("اكتب رسالتك هنا...")} maxLength={1000} rows={2} />
          <div className="community-compose-footer">
            <small>{draft.length}/1000</small>
            <button className="btn" type="submit" disabled={sending || !draft.trim()}>{sending ? t("جارٍ الإرسال...") : t("إرسال الرسالة")}</button>
          </div>
        </form>
      </section>
      <p className="community-guideline">يرجى احترام الأعضاء وعدم مشاركة معلوماتك السرية أو بيانات الدفع في الدردشة.</p>
    </main>
  );
}
