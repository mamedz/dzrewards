"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, isPreviewAuthDisabled } from "../../lib/supabase";

export default function SupportPage() {
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    if (isPreviewAuthDisabled) {
      setError("مراسلة الإدارة غير متصلة في المعاينة التجريبية؛ لن يتم الوصول إلى رسائل حقيقية.");
      setLoading(false);
      return;
    }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) { window.location.href = "/login"; return; }
    setUser(auth.user);
    const { data, error: queryError } = await supabase.from("admin_messages")
      .select("id,user_id,sender_id,message,created_at,read_at")
      .eq("user_id", auth.user.id).order("created_at", { ascending: true }).limit(200);
    if (queryError) setError("تعذر تحميل المحادثة: " + queryError.message);
    else {
      setMessages(data || []);
      const unread = (data || []).filter(x => x.sender_id !== auth.user.id && !x.read_at).map(x => x.id);
      if (unread.length) await supabase.from("admin_messages").update({ read_at: new Date().toISOString() }).in("id", unread);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function send(event) {
    event.preventDefault();
    if (isPreviewAuthDisabled) { setError("إرسال الرسائل غير مفعّل في المعاينة التجريبية."); return; }
    const message = draft.trim();
    if (!message || !user || sending) return;
    setSending(true); setError("");
    const { error: sendError } = await supabase.from("admin_messages").insert({
      user_id: user.id, sender_id: user.id, message
    });
    setSending(false);
    if (sendError) { setError("تعذر إرسال الرسالة: " + sendError.message); return; }
    setDraft("");
    await load();
  }

  return <main className="container" style={{ maxWidth: 850, paddingTop: 28, minHeight: "70vh" }}>
    <header className="site-header">
      <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
      <Link href="/dashboard" className="btn btn-outline">لوحة الحساب</Link>
    </header>
    <section className="hero" style={{ marginTop: 20 }}>
      <p>الدعم الرسمي</p><h1>مراسلة الإدارة</h1>
      <p><strong>DZ Rewards</strong> <span style={{ color: "#35c982" }}>✓ الإدارة الرسمية</span></p>
      <p>هذه محادثة خاصة بينك وبين إدارة المنصة، ولا يراها المستخدمون الآخرون.</p>
    </section>
    <section className="card" style={{ marginTop: 20 }}>
      {error ? <p role="alert">{error}</p> : null}
      <div style={{ display: "grid", gap: 12, minHeight: 220, maxHeight: 480, overflowY: "auto", padding: 8 }}>
        {loading ? <p>جارٍ تحميل المحادثة...</p> : messages.length === 0 ? <p>لا توجد رسائل بعد. اكتب رسالتك وسنرد عليك هنا.</p> :
          messages.map(item => <article key={item.id} style={{ justifySelf: item.sender_id === user?.id ? "start" : "end", width: "min(88%, 560px)", padding: 14, borderRadius: 14, background: item.sender_id === user?.id ? "rgba(44,180,112,.12)" : "rgba(210,180,90,.12)", border: "1px solid var(--border)" }}>
            <strong>{item.sender_id === user?.id ? "أنت" : "DZ Rewards · الإدارة الرسمية"}</strong>
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.8, margin: "8px 0" }}>{item.message}</p>
            <small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
          </article>)}
      </div>
      <form onSubmit={send} style={{ marginTop: 18, display: "grid", gap: 10 }}>
        <label htmlFor="support-message">اكتب رسالتك للإدارة</label>
        <textarea id="support-message" rows={4} maxLength={2000} required value={draft} onChange={e => setDraft(e.target.value)} placeholder="اشرح استفسارك أو مشكلتك..." />
        <button className="btn" disabled={sending || !draft.trim()}>{sending ? "جارٍ الإرسال..." : "إرسال الرسالة"}</button>
      </form>
    </section>
  </main>;
}
