"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";

export default function SupportPage() {
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ownerAvatar, setOwnerAvatar] = useState("");
  const messagesBoxRef = useRef(null);

  const loadMessages = useCallback(async (userId) => {
    if (!userId) return;
    const { data, error: queryError } = await supabase
      .from("admin_messages")
      .select("id,user_id,sender_id,message,attachment_path,created_at,read_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (queryError) {
      setError("تعذر تحميل رسائلك. حاول تحديث الصفحة، وإذا استمرت المشكلة تواصل عبر البريد الإلكتروني.");
      return;
    }
    const rows = data || [];
    const withImages = await Promise.all(rows.map(async (item) => {
      if (!item.attachment_path) return item;
      const { data: signed } = await supabase.storage.from("support-attachments").createSignedUrl(item.attachment_path, 3600);
      return { ...item, attachment_url: signed?.signedUrl || "" };
    }));
    setMessages(withImages);
    const unread = (data || []).filter((m) => m.sender_id !== userId && !m.read_at).map((m) => m.id);
    if (unread.length) {
      const now = new Date().toISOString();
      const { error: readError } = await supabase.from("admin_messages").update({ read_at: now }).in("id", unread);
      if (!readError) setMessages((old) => old.map((m) => unread.includes(m.id) ? { ...m, read_at: now } : m));
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data?.user) {
        window.location.href = "/login?next=/support";
        return;
      }
      setUser(data.user);
      const { data: ownerProfile } = await supabase.from("profiles").select("avatar_url").eq("id", OWNER_ID).maybeSingle();
      let avatar = ownerProfile?.avatar_url || (data.user.id === OWNER_ID ? data.user.user_metadata?.avatar_url : "") || "";
      if (!avatar) {
        const { data: ownerPost } = await supabase.from("community_messages").select("avatar_url").eq("user_id", OWNER_ID).not("avatar_url", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
        avatar = ownerPost?.avatar_url || "";
      }
      if (active) setOwnerAvatar(avatar);
      await loadMessages(data.user.id);
      if (active) setLoading(false);
    })();
    return () => { active = false; };
  }, [loadMessages]);

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => loadMessages(user.id), 12000);
    return () => clearInterval(timer);
  }, [user, loadMessages]);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (!box || loading) return;
    requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
  }, [messages.length, loading]);

  async function sendMessage(event) {
    event.preventDefault();
    const message = draft.trim();
    if ((!message && !attachment) || !user || sending) return;
    setSending(true);
    setError("");
    setNotice("");
    let attachmentPath = null;
    if (attachment) {
      const ext = attachment.type === "image/png" ? "png" : attachment.type === "image/webp" ? "webp" : "jpg";
      attachmentPath = user.id + "/" + crypto.randomUUID() + "." + ext;
      const { error: uploadError } = await supabase.storage.from("support-attachments").upload(attachmentPath, attachment, { contentType: attachment.type, upsert: false });
      if (uploadError) {
        setSending(false);
        setError("تعذر رفع الصورة. تأكد أنها JPG أو PNG أو WEBP وأقل من 4 ميغابايت.");
        return;
      }
    }
    const { data, error: sendError } = await supabase
      .from("admin_messages")
      .insert({ user_id: user.id, sender_id: user.id, message, attachment_path: attachmentPath })
      .select("id,user_id,sender_id,message,attachment_path,created_at,read_at")
      .single();
    setSending(false);
    if (sendError) {
      setError("تعذر إرسال رسالتك. تحقق من اتصالك ثم حاول مجدداً.");
      return;
    }
    let sent = data;
    if (data.attachment_path) {
      const { data: signed } = await supabase.storage.from("support-attachments").createSignedUrl(data.attachment_path, 3600);
      sent = { ...data, attachment_url: signed?.signedUrl || "" };
    }
    setMessages((old) => [...old, sent]);
    setDraft("");
    setAttachment(null);
    setNotice("تم إرسال رسالتك إلى فريق الدعم.");
  }

  return (
    <main className="container support-page" style={{ maxWidth: 900, paddingTop: 20, paddingBottom: 42, minHeight: "70vh" }}>
      <section className="admin-hero support-hero" style={{ marginTop: 8 }}>
        <p className="admin-kicker">مركز المساعدة · DZ REWARDS</p>
        <h1>الدعم الفني</h1>
        <p>نحن هنا لمساعدتك. اشرح المشكلة وأرفق صورة إن لزم، وسنرد عليك داخل حسابك.</p>
      </section>
      {error ? <p role="alert" style={{ color: "#ffaaa0", margin: "12px 0" }}>{error}</p> : null}
      {notice ? <p role="status" style={{ color: "#35c982", margin: "12px 0" }}>{notice}</p> : null}
      <section className="card support-chat-card" style={{ padding: 16, marginTop: 14 }}>
        <div className="support-chat-heading" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
          <div><h2 style={{ margin: 0 }}>محادثتك مع فريق الدعم</h2><small style={{ color: "var(--muted)" }}>تظهر الردود الجديدة تلقائياً كل 12 ثانية.</small></div>
          <button className="btn btn-outline" type="button" onClick={() => user && loadMessages(user.id)}>تحديث</button>
        </div>
        <div ref={messagesBoxRef} className="support-chat-messages" aria-live="polite">
          {loading ? <p className="support-chat-state">جارٍ تحميل المحادثة...</p> : messages.length ? messages.map((item) => {
            const mine = item.sender_id === user?.id;
            const ownerMessage = item.sender_id === OWNER_ID;
            return <article key={item.id} className={`support-chat-message ${mine ? "mine" : "received"} ${ownerMessage ? "owner-message" : ""}`}>
              <div className="support-chat-bubble">
                <div className="support-chat-meta">
                  {ownerMessage && ownerAvatar ? <img className="support-owner-avatar" src={ownerAvatar} alt="صورة مالك DZ Rewards" /> : null}
                  <strong>{mine ? "أنت" : ownerMessage ? "DZ Rewards" : "دعم DZ Rewards"}</strong>
                  {ownerMessage ? <span className="support-owner-badge">✦ OWNER</span> : null}
                  <time>{new Date(item.created_at).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</time>
                </div>
                {item.message ? <p>{item.message}</p> : null}
                {item.attachment_url ? <a href={item.attachment_url} target="_blank" rel="noreferrer"><img className="support-chat-attachment" src={item.attachment_url} alt="صورة مرفقة برسالة الدعم" /></a> : null}
              </div>
            </article>;
          }) : <p className="support-chat-state">لا توجد رسائل بعد. اكتب رسالتك الأولى وسنساعدك.</p>}
        </div>
        <form className="support-chat-compose" onSubmit={sendMessage}>
          <label className="support-compose-label" htmlFor="support-message">رسالتك إلى الدعم</label>
          <div className="support-compose-input-shell">
            <textarea id="support-message" value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={2000} placeholder="اكتب رسالتك هنا..." />
            <div className="support-compose-toolbar">
              <label className="support-attach-label" htmlFor="support-attachment" aria-label="إرفاق صورة" title="إرفاق صورة"><span aria-hidden="true">＋</span></label>
              <input id="support-attachment" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setAttachment(e.target.files?.[0] || null)} />
              <small className="support-compose-count">{draft.length}/2000</small>
              <button className="support-send-icon" type="submit" aria-label="إرسال الرسالة" title="إرسال الرسالة" disabled={sending || (!draft.trim() && !attachment)}>{sending ? <span className="support-send-loading">…</span> : <span aria-hidden="true">↑</span>}</button>
            </div>
          </div>
          {attachment ? <div className="support-file-hint support-file-selected">تم اختيار الصورة: {attachment.name} · {(attachment.size / 1024 / 1024).toFixed(2)} MB <button type="button" onClick={() => { setAttachment(null); const input = document.getElementById("support-attachment"); if (input) input.value = ""; }} aria-label="إزالة الصورة">×</button></div> : <small className="support-file-hint">＋ لإرفاق صورة · JPG أو PNG أو WEBP · الحد الأقصى 4 MB</small>}
        </form>
      </section>
      <p style={{ color: "var(--muted)", textAlign: "center", marginTop: 16, fontSize: 13 }}>لا ترسل كلمة المرور أو رموز التحقق أو بياناتك البنكية في الرسائل.</p>
    </main>
  );
}
