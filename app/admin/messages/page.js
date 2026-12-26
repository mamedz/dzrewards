"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

export default function AdminMessagesPage() {
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function loadThreads() {
    const { data: admin } = await supabase.rpc("is_current_user_admin");
    if (admin !== true) { window.location.href = "/dashboard"; return; }
    const [{ data, error: queryError }, { data: users }] = await Promise.all([
      supabase.from("admin_messages").select("user_id,sender_id,message,created_at,read_at").order("created_at", { ascending: false }).limit(1000),
      supabase.rpc("admin_list_users")
    ]);
    if (queryError) { setError("تعذر تحميل الرسائل. تأكد من تطبيق تحديث قاعدة البيانات."); setLoading(false); return; }
    const map = new Map();
    for (const row of data || []) {
      const old = map.get(row.user_id);
      if (!old || new Date(row.created_at) > new Date(old.created_at)) map.set(row.user_id, row);
    }
    const list = Array.from(map.entries()).map(([user_id, last]) => {
      const profile = (users || []).find(u => u.user_id === user_id);
      return { user_id, ...last, display_name: profile?.full_name || profile?.username || profile?.email || user_id };
    });
    setThreads(list);
    if (!selected && list.length) setSelected(list[0].user_id);
    setLoading(false);
  }

  async function loadMessages(userId) {
    if (!userId) { setMessages([]); return; }
    const { data: auth } = await supabase.auth.getUser();
    const currentAdminId = auth?.user?.id;
    const { data, error: queryError } = await supabase.from("admin_messages")
      .select("id,user_id,sender_id,message,created_at,read_at").eq("user_id", userId)
      .order("created_at", { ascending: true }).limit(200);
    if (queryError) { setError("تعذر فتح المحادثة."); return; }
    setMessages(data || []);
    const unread = (data || []).filter(x => x.sender_id !== currentAdminId && !x.read_at).map(x => x.id);
    if (unread.length) await supabase.from("admin_messages").update({ read_at: new Date().toISOString() }).in("id", unread);
  }

  useEffect(() => { loadThreads(); }, []);
  useEffect(() => { loadMessages(selected); }, [selected]);

  async function send(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!selected || !message || sending) return;
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return;
    setSending(true); setError("");
    const { error: sendError } = await supabase.from("admin_messages").insert({
      user_id: selected, sender_id: auth.user.id, message
    });
    setSending(false);
    if (sendError) { setError("تعذر إرسال الرد."); return; }
    setDraft("");
    await loadMessages(selected);
    await loadThreads();
  }

  return <main className="container" style={{ maxWidth: 1100, paddingTop: 28, minHeight: "70vh" }}>
    <header className="site-header"><Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link><Link href="/admin/withdrawals" className="btn btn-outline">لوحة الإدارة</Link></header>
    <section className="admin-hero"><p className="admin-kicker">DZ REWARDS / OFFICIAL SUPPORT</p><h1>DZ Rewards · الإدارة الرسمية ✓</h1><p>محادثات خاصة مع المستخدمين. لا يستطيع المستخدم رؤية محادثات الآخرين.</p></section>
    {error ? <p role="alert">{error}</p> : null}
    <section className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginTop: 20 }}>
      <aside>
        <h2>المحادثات ({threads.length})</h2>
        {loading ? <p>جارٍ تحميل المحادثات...</p> : threads.length === 0 ? <p>لا توجد رسائل واردة.</p> : threads.map(t => <button key={t.user_id} type="button" onClick={() => setSelected(t.user_id)} className="btn btn-outline" style={{ display: "block", width: "100%", textAlign: "right", marginBottom: 8, borderColor: selected === t.user_id ? "var(--gold)" : undefined }}>
          <strong style={{ display: "block", overflowWrap: "anywhere" }}>{t.display_name}</strong><small dir="ltr">{t.user_id.slice(0, 12)}…</small><small style={{ display: "block" }}>{t.message.slice(0, 65)}</small>
        </button>)}
      </aside>
      <div>
        <h2>المحادثة</h2>
        <div style={{ display: "grid", gap: 12, minHeight: 300, maxHeight: 480, overflowY: "auto", padding: 8 }}>
          {messages.map(m => <article key={m.id} style={{ justifySelf: m.sender_id === selected ? "start" : "end", width: "min(90%, 560px)", padding: 14, borderRadius: 14, border: "1px solid var(--border)", background: m.sender_id === selected ? "rgba(44,180,112,.12)" : "rgba(210,180,90,.12)" }}>
            <strong>{m.sender_id === selected ? "المستخدم" : "DZ Rewards · الإدارة الرسمية"}</strong><p style={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>{m.message}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small>
          </article>)}
        </div>
        <form onSubmit={send} style={{ display: "grid", gap: 10, marginTop: 14 }}>
          <textarea rows={4} maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} placeholder="اكتب رد الإدارة باسم DZ Rewards..." required />
          <button className="btn" disabled={!selected || sending || !draft.trim()}>{sending ? "جارٍ الإرسال..." : "إرسال الرد"}</button>
        </form>
      </div>
    </section>
  </main>;
}
