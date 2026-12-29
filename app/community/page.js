"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";

export default function CommunityPage() {
  const router = useRouter();
  const { t } = useLocale();
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [ownerAvatar, setOwnerAvatar] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [openUserActions, setOpenUserActions] = useState("");
  const [messageTarget, setMessageTarget] = useState(null);
  const [ownerMessageDraft, setOwnerMessageDraft] = useState("");
  const [ownerMessageSending, setOwnerMessageSending] = useState(false);
  const bottomRef = useRef(null);
  const messagesBoxRef = useRef(null);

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
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data?.user) {
        router.replace("/login");
        return;
      }
      if (!active) return;
      setUser(data.user);
      setIsOwner(data.user.id === OWNER_ID);
      const { data: ownerProfile } = await supabase.from("profiles").select("avatar_url").eq("id", OWNER_ID).maybeSingle();
      if (active) setOwnerAvatar(ownerProfile?.avatar_url || "");
      await loadMessages();
      if (active) setLoading(false);
    }
    init();
    const timer = setInterval(loadMessages, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [router, loadMessages]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (!box || loading) return;
    requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
  }, [messages.length, loading]);

  async function sendMessage(event) {
    event.preventDefault();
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
        <div ref={messagesBoxRef} className="community-messages" aria-live="polite">
          {messages.length === 0 ? (
            <div className="community-empty"><span>✦</span><strong>{t("كن أول من يرسل رسالة")}</strong><p>{t("ابدأ الحديث مع مجتمع DZ Rewards.")}</p></div>
          ) : messages.map((item) => {
            const mine = item.user_id === user?.id;
            const ownerMessage = item.user_id === OWNER_ID;
            const avatar = ownerMessage ? (ownerAvatar || item.avatar_url) : item.avatar_url;
            const actionOpen = openUserActions === item.user_id;
            return (
              <article key={item.id} className={`community-message ${mine ? "mine" : ""} ${ownerMessage ? "owner-message" : ""}`}>
                {avatar
                  ? <img className={`community-avatar ${ownerMessage ? "community-owner-avatar" : ""}`} src={avatar} alt={ownerMessage ? "DZ Rewards Owner" : ""} />
                  : <div className={`community-avatar community-avatar-fallback ${ownerMessage ? "community-owner-avatar" : ""}`}>{(ownerMessage ? "D" : item.author_name || "D").slice(0,1).toUpperCase()}</div>}
                <div className="community-message-body">
                  <div className="community-message-meta">
                    <strong>{isOwner && !ownerMessage ? <button type="button" className="community-user-name-action" onClick={() => { setOpenUserActions(actionOpen ? "" : item.user_id); setMessageTarget(null); }}>{mine ? t("أنت") : item.author_name}</button> : (ownerMessage ? "DZ Rewards" : mine ? t("أنت") : item.author_name)}{ownerMessage ? <span className="community-owner-badge">✦ OWNER</span> : null}</strong>
                    {isOwner && !ownerMessage ? <button type="button" className="community-user-kebab" aria-label="إعدادات المستخدم" aria-expanded={actionOpen} onClick={() => { setOpenUserActions(actionOpen ? "" : item.user_id); setMessageTarget(null); }}>⋮</button> : null}
                    <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                  <p>{item.message}</p>
                  {actionOpen && isOwner && !ownerMessage ? <div className="community-owner-actions"><button type="button" onClick={() => { setMessageTarget({ id: item.user_id, name: item.author_name || "المستخدم" }); setOwnerMessageDraft(""); }}>✉ مراسلة المستخدم</button><button type="button" className="danger" onClick={async () => { if (!window.confirm("هل تريد حذف هذه الرسالة من المجتمع لدى جميع المستخدمين؟")) return; const { error } = await supabase.from("community_messages").delete().eq("id", item.id); if (error) setNotice("تعذر حذف الرسالة: " + error.message); else { setMessages((old) => old.filter((row) => row.id !== item.id)); setNotice("تم حذف الرسالة من المجتمع لدى الجميع."); } setOpenUserActions(""); }}>حذف الرسالة للجميع</button></div> : null}
                </div>
              </article>
            );
          })}
          <div ref={bottomRef} />
        </div>
        {messageTarget && isOwner ? <form className="community-owner-dm" onSubmit={async (event) => { event.preventDefault(); const message = ownerMessageDraft.trim(); if (!message || ownerMessageSending) return; setOwnerMessageSending(true); const { error } = await supabase.from("admin_messages").insert({ user_id: messageTarget.id, sender_id: user.id, message }); setOwnerMessageSending(false); if (error) setNotice("تعذر إرسال الرسالة الخاصة: " + error.message); else { setNotice("تم إرسال رسالة خاصة إلى " + messageTarget.name + "."); setMessageTarget(null); setOwnerMessageDraft(""); } }}><strong>مراسلة خاصة إلى {messageTarget.name}</strong><textarea value={ownerMessageDraft} onChange={(event) => setOwnerMessageDraft(event.target.value)} rows={3} maxLength={2000} placeholder="اكتب رسالة خاصة للمستخدم..." /><div><button type="button" className="btn btn-outline" onClick={() => setMessageTarget(null)}>إلغاء</button><button type="submit" className="btn" disabled={ownerMessageSending || !ownerMessageDraft.trim()}>{ownerMessageSending ? "جارٍ الإرسال..." : "إرسال خاص"}</button></div></form> : null}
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
