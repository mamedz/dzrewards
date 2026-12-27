"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

export default function AdminMessagesPage() {
  const [admin, setAdmin] = useState(null);
  const [users, setUsers] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) { window.location.href = "/login"; return; }
      const { data: allowed, error: permissionError } = await supabase.rpc("is_current_user_admin");
      if (!active) return;
      if (permissionError || allowed !== true) { window.location.href = "/dashboard"; return; }
      setAdmin(auth.user);
      const { data, error: usersError } = await supabase.rpc("admin_list_users");
      if (!active) return;
      if (usersError) setError("تعذر تحميل قائمة المستخدمين. تحقق من صلاحيات الإدارة.");
      else {
        const list = data || [];
        setUsers(list);
        if (list.length) setSelectedId(list[0].user_id);
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const loadMessages = useCallback(async () => {
    if (!selectedId) { setMessages([]); return; }
    setMessagesLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("admin_messages")
      .select("id,user_id,sender_id,message,created_at,read_at")
      .eq("user_id", selectedId)
      .order("created_at", { ascending: true });
    if (loadError) setError("تعذر تحميل المحادثة. تحقق من صلاحيات قراءة الرسائل.");
    else {
      const rows = data || [];
      setMessages(rows);
      const unreadIds = rows.filter((item) => item.sender_id !== admin?.id && !item.read_at).map((item) => item.id);
      if (unreadIds.length) {
        const now = new Date().toISOString();
        const { error: readError } = await supabase.from("admin_messages").update({ read_at: now }).in("id", unreadIds);
        if (!readError) setMessages((old) => old.map((item) => unreadIds.includes(item.id) ? { ...item, read_at: now } : item));
      }
    }
    setMessagesLoading(false);
  }, [selectedId, admin]);

  useEffect(() => { if (admin) loadMessages(); }, [admin, loadMessages]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) => [user.email, user.full_name, user.username, user.phone, user.user_id]
      .some((value) => String(value || "").toLowerCase().includes(q)));
  }, [users, search]);

  const selectedUser = users.find((user) => user.user_id === selectedId);

  async function sendMessage(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!selectedId || !message || sending) return;
    setSending(true);
    setError("");
    setNotice("");
    const { data, error: sendError } = await supabase
      .from("admin_messages")
      .insert({ user_id: selectedId, sender_id: admin.id, message })
      .select("id,user_id,sender_id,message,created_at,read_at")
      .single();
    setSending(false);
    if (sendError) {
      setError(sendError.message || "تعذر إرسال الرسالة. حاول مرة أخرى.");
      return;
    }
    setMessages((old) => [...old, data]);
    setDraft("");
    setNotice("تم إرسال الرسالة بنجاح.");
  }

  return (
    <main className="container" style={{ maxWidth: 1100, paddingTop: 24, minHeight: "70vh" }}>
      <header className="site-header" style={{ gap: 10, flexWrap: "wrap" }}>
        <Link href="/" className="logo">DZ <span style={{ color: "var(--gold)" }}>REWARDS</span></Link>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/admin" className="btn btn-outline">مركز الإدارة</Link>
          <Link href="/admin/notifications" className="btn btn-outline">الإشعارات</Link>
          <Link href="/admin/withdrawals" className="btn btn-outline">المستخدمون والسحب</Link>
        </div>
      </header>

      <section className="admin-hero" style={{ marginTop: 18 }}>
        <p className="admin-kicker">DZ REWARDS / SUPPORT INBOX</p>
        <h1>رسائل المستخدمين</h1>
        <p>تابع رسائل الدعم وأرسل رداً مباشراً إلى صاحب الحساب.</p>
      </section>

      {error ? <p role="alert" style={{ color: "#ffaaa0", marginTop: 14 }}>{error}</p> : null}
      {notice ? <p role="status" style={{ color: "#35c982", marginTop: 14 }}>{notice}</p> : null}

      {loading ? <section className="card" style={{ marginTop: 18, padding: 20 }}>جارٍ تحميل صندوق الرسائل...</section> : (
        <section style={{ display: "grid", gridTemplateColumns: "minmax(230px, 0.8fr) minmax(0, 1.7fr)", gap: 16, marginTop: 18, alignItems: "start" }}>
          <aside className="card" style={{ padding: 14, minWidth: 0 }}>
            <h2 style={{ margin: "4px 4px 12px" }}>الحسابات ({users.length})</h2>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن مستخدم..." aria-label="البحث عن مستخدم" style={{ width: "100%", marginBottom: 12 }} />
            <div style={{ display: "grid", gap: 8, maxHeight: 560, overflowY: "auto" }}>
              {filteredUsers.map((user) => (
                <button key={user.user_id} type="button" onClick={() => { setSelectedId(user.user_id); setNotice(""); }}
                  className={selectedId === user.user_id ? "btn" : "btn btn-outline"}
                  style={{ width: "100%", textAlign: "right", display: "block", whiteSpace: "normal", padding: 12 }}>
                  <strong style={{ display: "block" }}>{user.full_name || user.username || "مستخدم"}</strong>
                  <small style={{ display: "block", opacity: .8, overflowWrap: "anywhere" }}>{user.email || user.user_id}</small>
                </button>
              ))}
              {!filteredUsers.length ? <p style={{ padding: 8 }}>لا توجد نتائج مطابقة.</p> : null}
            </div>
          </aside>

          <section className="card" style={{ padding: 16, minWidth: 0 }}>
            {selectedUser ? <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", borderBottom: "1px solid var(--border, #294438)", paddingBottom: 12 }}>
                <div><h2 style={{ margin: 0 }}>{selectedUser.full_name || selectedUser.username || "مستخدم"}</h2><small>{selectedUser.email || selectedUser.user_id}</small></div>
                <button type="button" className="btn btn-outline" onClick={loadMessages} disabled={messagesLoading}>تحديث المحادثة</button>
              </div>
              <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "16px 2px", minHeight: 260, maxHeight: 480, overflowY: "auto" }}>
                {messagesLoading ? <p>جارٍ تحميل الرسائل...</p> : messages.length ? messages.map((item) => {
                  const mine = item.sender_id === admin?.id;
                  return <article key={item.id} style={{ alignSelf: mine ? "flex-start" : "flex-end", width: "min(88%, 560px)", padding: 12, borderRadius: 14, background: mine ? "rgba(212,175,55,.12)" : "rgba(35,190,115,.10)", border: "1px solid var(--border, #294438)" }}>
                    <small style={{ color: "var(--muted, #a8b5ad)" }}>{mine ? "إدارة DZ Rewards" : "المستخدم"} · {new Date(item.created_at).toLocaleString("ar-DZ")}</small>
                    <p style={{ margin: "7px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.8 }}>{item.message}</p>
                  </article>;
                }) : <p style={{ textAlign: "center", margin: "auto", opacity: .75 }}>لا توجد رسائل في هذه المحادثة بعد.</p>}
              </div>
              <form onSubmit={sendMessage} style={{ borderTop: "1px solid var(--border, #294438)", paddingTop: 14 }}>
                <label htmlFor="admin-reply">اكتب ردك</label>
                <textarea id="admin-reply" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} rows={4} placeholder="اكتب رسالتك للمستخدم..." style={{ width: "100%", marginTop: 8, resize: "vertical" }} />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                  <small>{draft.length}/2000</small>
                  <button type="submit" className="btn" disabled={sending || !draft.trim()}>{sending ? "جارٍ الإرسال..." : "إرسال الرد"}</button>
                </div>
              </form>
            </> : <p style={{ textAlign: "center", padding: 40 }}>لا يوجد مستخدمون لعرض محادثاتهم.</p>}
          </section>
        </section>
      )}
      <style jsx>{`
        @media (max-width: 720px) {
          section[style*="grid-template-columns: minmax(230px"] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </main>
  );
}
