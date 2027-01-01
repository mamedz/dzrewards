"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

export default function AdminMessagesPage() {
  const [admin, setAdmin] = useState(null);
  const [users, setUsers] = useState([]);
  const [inbox, setInbox] = useState({});
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState("contacted");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ownerAvatar, setOwnerAvatar] = useState("");
  const messagesBoxRef = useRef(null);

  const loadInbox = useCallback(async (knownUsers) => {
    const { data, error: inboxError } = await supabase
      .from("admin_messages")
      .select("id,user_id,sender_id,message,attachment_path,created_at,read_at")
      .order("created_at", { ascending: false });
    if (inboxError) {
      setError("تعذر تحميل ملخص طلبات الدعم. تحقق من صلاحيات قراءة الرسائل.");
      return;
    }
    const grouped = {};
    for (const item of data || []) {
      if (!grouped[item.user_id]) grouped[item.user_id] = { latest: item, unread: 0, count: 0 };
      grouped[item.user_id].count += 1;
      if (item.sender_id !== admin?.id && !item.read_at) grouped[item.user_id].unread += 1;
    }
    setInbox(grouped);
  }, [admin]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) { window.location.href = "/login"; return; }
      const { data: canManageMessages, error: messagePermissionError } = await supabase.rpc("dz_has_admin_permission", { p_permission: "manage_messages" });
      if (!active) return;
      if (messagePermissionError || canManageMessages !== true) { window.location.href = "/admin"; return; }
      setAdmin(auth.user);
      const { data: ownerProfile } = await supabase.from("profiles").select("avatar_url").eq("id", auth.user.id).maybeSingle();
      let avatar = ownerProfile?.avatar_url || auth.user.user_metadata?.avatar_url || "";
      if (!avatar) {
        const { data: ownerPost } = await supabase.from("community_messages").select("avatar_url").eq("user_id", auth.user.id).not("avatar_url", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
        avatar = ownerPost?.avatar_url || "";
      }
      if (active) setOwnerAvatar(avatar);
      const { data, error: usersError } = await supabase.rpc("admin_list_support_contacts");
      if (!active) return;
      if (usersError) setError("تعذر تحميل محادثات الدعم. تحقق من صلاحية إدارة الرسائل.");
      else {
        const list = data || [];
        setUsers(list);
        const requestedUserId = new URLSearchParams(window.location.search).get("user");
        const requestedUser = requestedUserId && list.some((item) => item.user_id === requestedUserId);
        if (requestedUser) setSelectedId(requestedUserId);
        else if (list.length) setSelectedId(list[0].user_id);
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
      .select("id,user_id,sender_id,message,attachment_path,created_at,read_at")
      .eq("user_id", selectedId)
      .order("created_at", { ascending: true });
    if (loadError) setError("تعذر تحميل المحادثة. تحقق من صلاحيات قراءة الرسائل.");
    else {
      const rows = data || [];
      const withImages = await Promise.all(rows.map(async (item) => {
        if (!item.attachment_path) return item;
        const { data: signed } = await supabase.storage.from("support-attachments").createSignedUrl(item.attachment_path, 3600);
        return { ...item, attachment_url: signed?.signedUrl || "" };
      }));
      setMessages(withImages);
      const unreadIds = rows.filter((item) => item.sender_id !== admin?.id && !item.read_at).map((item) => item.id);
      if (unreadIds.length) {
        const now = new Date().toISOString();
        const { error: readError } = await supabase.from("admin_messages").update({ read_at: now }).in("id", unreadIds);
        if (!readError) setMessages((old) => old.map((item) => unreadIds.includes(item.id) ? { ...item, read_at: now } : item));
      }
    }
    setMessagesLoading(false);
    await loadInbox(users);
  }, [selectedId, admin, loadInbox, users]);

  useEffect(() => { if (admin) loadMessages(); }, [admin, loadMessages]);

  useEffect(() => {
    if (messagesLoading) return;
    const frame = requestAnimationFrame(() => {
      const box = messagesBoxRef.current;
      if (box) box.scrollTop = box.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, messagesLoading, selectedId]);
  useEffect(() => {
    if (!admin) return;
    loadInbox(users);
    const timer = setInterval(() => loadInbox(users), 12000);
    return () => clearInterval(timer);
  }, [admin, users, loadInbox]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((user) => {
      const summary = inbox[user.user_id];
      const hasContacted = Boolean(summary?.count);
      const matchesFilter = inboxFilter === "pending" ? (summary?.unread || 0) > 0 : hasContacted;
      const matchesSearch = !q || [user.email, user.full_name, user.username, user.phone, user.user_id]
        .some((value) => String(value || "").toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
    return [...list].sort((a, b) => {
      const ai = inbox[a.user_id] || {};
      const bi = inbox[b.user_id] || {};
      return (bi.unread || 0) - (ai.unread || 0) ||
        new Date(bi.latest?.created_at || 0) - new Date(ai.latest?.created_at || 0);
    });
  }, [users, search, inbox, inboxFilter]);

  const selectedUser = users.find((user) => user.user_id === selectedId);
  const unreadConversations = Object.values(inbox).filter((item) => item.unread > 0).length;
  const totalRequests = Object.keys(inbox).length;

  async function sendMessage(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!selectedId || (!message && !attachment) || sending) return;
    setSending(true);
    setError("");
    setNotice("");
    let attachmentPath = null;
    if (attachment) {
      const ext = attachment.type === "image/png" ? "png" : attachment.type === "image/webp" ? "webp" : "jpg";
      attachmentPath = selectedId + "/" + crypto.randomUUID() + "." + ext;
      const { error: uploadError } = await supabase.storage.from("support-attachments").upload(attachmentPath, attachment, { contentType: attachment.type, upsert: false });
      if (uploadError) {
        setSending(false);
        setError("تعذر رفع الصورة. تأكد أنها JPG أو PNG أو WEBP وأقل من 4 ميغابايت.");
        return;
      }
    }
    const { data, error: sendError } = await supabase
      .from("admin_messages")
      .insert({ user_id: selectedId, sender_id: admin.id, message, attachment_path: attachmentPath })
      .select("id,user_id,sender_id,message,attachment_path,created_at,read_at")
      .single();
    setSending(false);
    if (sendError) {
      setError(sendError.message || "تعذر إرسال الرسالة. حاول مرة أخرى.");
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
    setNotice("تم إرسال الرد بنجاح.");
    await loadInbox(users);
  }

  return (
    <main className="container admin-support-inbox" style={{ maxWidth: 1100, paddingTop: 24, minHeight: "70vh" }}>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Link href="/admin" className="btn btn-outline">مركز الإدارة</Link>
        <Link href="/admin/notifications" className="btn btn-outline">الإشعارات</Link>
        <Link href="/admin/withdrawals" className="btn btn-outline">المستخدمون والسحب</Link>
      </div>

      <section className="admin-hero" style={{ marginTop: 18 }}>
        <p className="admin-kicker">DZ REWARDS / SUPPORT INBOX</p>
        <h1>صندوق وارد الدعم الفني</h1>
        <p>هنا تظهر الحسابات التي تواصلت مع الدعم، مع آخر رسالة وحالة كل محادثة.</p>
      </section>

      <section aria-label="ملخص طلبات الدعم" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))", gap: 14, marginTop: 18 }}>
        <button
          type="button"
          onClick={() => setInboxFilter("pending")}
          aria-pressed={inboxFilter === "pending"}
          aria-label={`عرض المحادثات بانتظار الرد: ${unreadConversations}`}
          style={{
            minWidth: 0, minHeight: 112, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14,
            padding: "20px 22px", textAlign: "right", font: "inherit", cursor: "pointer",
            color: "#f4f7f5", background: inboxFilter === "pending" ? "linear-gradient(135deg, rgba(229,184,75,.16), rgba(16,35,26,.98))" : "linear-gradient(135deg, #14271e, #0d1913)",
            border: inboxFilter === "pending" ? "2px solid #e5b84b" : "1px solid rgba(180,205,190,.2)",
            borderRadius: 22, boxShadow: inboxFilter === "pending" ? "0 8px 26px rgba(229,184,75,.09)" : "0 8px 22px rgba(0,0,0,.12)",
            transition: "border-color .2s ease, background .2s ease, transform .2s ease"
          }}
        >
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
            <span style={{ color: "#f4f7f5", fontSize: 15, fontWeight: 800, lineHeight: 1.6 }}>محادثات بانتظار الرد</span>
            <span style={{ color: "#aabbb0", fontSize: 12, lineHeight: 1.5 }}>رسائل تحتاج مراجعتك</span>
          </span>
          <span style={{ flex: "0 0 58px", width: 58, height: 58, display: "grid", placeItems: "center", borderRadius: 18, color: "#e5b84b", background: "rgba(229,184,75,.13)", border: "1px solid rgba(229,184,75,.25)", fontSize: 25, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{unreadConversations}</span>
        </button>

        <button
          type="button"
          onClick={() => setInboxFilter("contacted")}
          aria-pressed={inboxFilter === "contacted"}
          aria-label={`عرض الحسابات التي تواصلت مع الدعم: ${totalRequests}`}
          style={{
            minWidth: 0, minHeight: 112, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14,
            padding: "20px 22px", textAlign: "right", font: "inherit", cursor: "pointer",
            color: "#f4f7f5", background: inboxFilter === "contacted" ? "linear-gradient(135deg, rgba(22,199,132,.15), rgba(16,35,26,.98))" : "linear-gradient(135deg, #14271e, #0d1913)",
            border: inboxFilter === "contacted" ? "2px solid #16c784" : "1px solid rgba(180,205,190,.2)",
            borderRadius: 22, boxShadow: inboxFilter === "contacted" ? "0 8px 26px rgba(22,199,132,.08)" : "0 8px 22px rgba(0,0,0,.12)",
            transition: "border-color .2s ease, background .2s ease, transform .2s ease"
          }}
        >
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
            <span style={{ color: "#f4f7f5", fontSize: 15, fontWeight: 800, lineHeight: 1.6 }}>حسابات تواصلت مع الدعم</span>
            <span style={{ color: "#aabbb0", fontSize: 12, lineHeight: 1.5 }}>جميع طلبات الدعم الواردة</span>
          </span>
          <span style={{ flex: "0 0 58px", width: 58, height: 58, display: "grid", placeItems: "center", borderRadius: 18, color: "#7ce0b4", background: "rgba(22,199,132,.13)", border: "1px solid rgba(22,199,132,.25)", fontSize: 25, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{totalRequests}</span>
        </button>
      </section>

      {error ? <p role="alert" style={{ color: "#ffaaa0", marginTop: 14 }}>{error}</p> : null}
      {notice ? <p role="status" style={{ color: "#35c982", marginTop: 14 }}>{notice}</p> : null}

      {loading ? <section className="card" style={{ marginTop: 18, padding: 20 }}>جارٍ تحميل صندوق الرسائل...</section> : (
        <section style={{ display: "grid", gridTemplateColumns: "minmax(250px, 0.9fr) minmax(0, 1.7fr)", gap: 16, marginTop: 18, alignItems: "start" }}>
          <aside className="card" style={{ padding: 14, minWidth: 0 }}>
            <h2 style={{ margin: "4px 4px 12px" }}>{inboxFilter === "pending" ? "محادثات بانتظار الرد" : "طلبات الدعم"} ({filteredUsers.length})</h2>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو البريد..." aria-label="البحث عن مستخدم" style={{ width: "100%", marginBottom: 12 }} />
            <div style={{ display: "grid", gap: 8, maxHeight: 600, overflowY: "auto" }}>
              {filteredUsers.map((user) => {
                const summary = inbox[user.user_id];
                const latest = summary?.latest;
                return (
                  <button key={user.user_id} type="button" onClick={() => { setSelectedId(user.user_id); setNotice(""); }}
                    className={selectedId === user.user_id ? "btn" : "btn btn-outline"}
                    style={{ width: "100%", textAlign: "right", display: "block", whiteSpace: "normal", padding: 12 }}>
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                      <strong>{user.full_name || user.username || "مستخدم"}</strong>
                      {summary?.unread > 0 ? <span style={{ background: "#c78a24", color: "#17130a", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 800 }}>{summary.unread} جديد</span> : null}
                    </span>
                    <small style={{ display: "block", opacity: .8, overflowWrap: "anywhere", marginTop: 3 }}>{user.email || user.user_id}</small>
                    <span style={{ display: "block", fontSize: 12, marginTop: 8, opacity: .9, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{latest?.message || "لم يرسل طلب دعم بعد"}</span>
                    <small style={{ display: "flex", justifyContent: "space-between", gap: 6, marginTop: 6, opacity: .7 }}>
                      <span>{latest ? new Date(latest.created_at).toLocaleString("ar-DZ") : "—"}</span>
                      <span>{summary?.unread > 0 ? "بانتظار الرد" : latest ? "تمت مراجعة الرسائل" : "لا توجد محادثة"}</span>
                    </small>
                  </button>
                );
              })}
              {!filteredUsers.length ? <p style={{ padding: 8 }}>{inboxFilter === "pending" ? "لا توجد محادثات تنتظر الرد حالياً." : "لا توجد حسابات تواصلت مع الدعم بعد."}</p> : null}
            </div>
          </aside>

          <section className="card" style={{ padding: 16, minWidth: 0 }}>
            {selectedUser ? <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", borderBottom: "1px solid var(--border, #294438)", paddingBottom: 12 }}>
                <div><h2 style={{ margin: 0 }}>{selectedUser.full_name || selectedUser.username || "مستخدم"}</h2><small>{selectedUser.email || selectedUser.user_id}</small></div>
                <button type="button" className="btn btn-outline" onClick={loadMessages} disabled={messagesLoading}>تحديث المحادثة</button>
              </div>
              <div ref={messagesBoxRef} className="support-chat-messages admin-support-messages" aria-live="polite">
                {messagesLoading ? <p className="support-chat-state">جارٍ تحميل الرسائل...</p> : messages.length ? messages.map((item) => {
                  const mine = item.sender_id === admin?.id;
                  return <article key={item.id} className={`support-chat-message ${mine ? "owner-message received" : "mine"}`}>
                    <div className="support-chat-bubble">
                      <div className="support-chat-meta">
                        {mine && ownerAvatar ? <img className="support-owner-avatar" src={ownerAvatar} alt="صورة مالك DZ Rewards" /> : null}
                        <strong>{mine ? "DZ Rewards" : "المستخدم"}</strong>
                        {mine ? <span className="support-owner-badge">✦ OWNER</span> : null}
                        <time>{new Date(item.created_at).toLocaleTimeString("ar-DZ", { hour: "2-digit", minute: "2-digit" })}</time>
                      </div>
                      {item.message ? <p>{item.message}</p> : null}
                      {item.attachment_url ? <a href={item.attachment_url} target="_blank" rel="noreferrer"><img className="support-chat-attachment" src={item.attachment_url} alt="صورة مرفقة برسالة الدعم" /></a> : null}
                    </div>
                  </article>;
                }) : <p className="support-chat-state">لا توجد رسائل في هذه المحادثة بعد.</p>}
              </div>
              <form className="support-chat-compose admin-support-compose" onSubmit={sendMessage}>
                <div className="support-compose-input-shell">
                  <textarea id="admin-reply" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} rows={2} placeholder="اكتب ردك للمستخدم..." className="admin-support-reply" aria-label="اكتب ردك للمستخدم" />
                  <div className="support-compose-toolbar">
                    <label className="support-attach-label" htmlFor="admin-support-attachment" aria-label="إرفاق صورة" title="إرفاق صورة"><span aria-hidden="true">＋</span></label>
                    <input id="admin-support-attachment" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setAttachment(e.target.files?.[0] || null)} />
                    <button className="support-send-icon" type="submit" aria-label="إرسال الرد" title="إرسال الرد" disabled={sending || (!draft.trim() && !attachment)}>{sending ? <span className="support-send-loading">…</span> : <span aria-hidden="true">↑</span>}</button>
                  </div>
                </div>
                {attachment ? <div className="support-file-selected">تم اختيار الصورة: {attachment.name} · {(attachment.size / 1024 / 1024).toFixed(2)} MB <button type="button" onClick={() => { setAttachment(null); const input = document.getElementById("admin-support-attachment"); if (input) input.value = ""; }} aria-label="إزالة الصورة">×</button></div> : null}
                <div className="support-compose-count"><small>{draft.length}/2000</small><small>JPG أو PNG أو WEBP · الحد الأقصى 4 MB</small></div>
              </form>
            </> : <p style={{ textAlign: "center", padding: 40 }}>لا يوجد مستخدمون لعرض محادثاتهم.</p>}
          </section>
        </section>
      )}
      <style jsx>{`
        @media (max-width: 720px) {
          section[style*="grid-template-columns: minmax(250px"] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </main>
  );
}
