"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const labels = {
  pending: "قيد المراجعة",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
  paid: "تم الدفع"
};

export default function AdminWithdrawalsPage() {
  const [items, setItems] = useState([]);
  const [pageView, setPageView] = useState("all");
  const [users, setUsers] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [withdrawalExemptions, setWithdrawalExemptions] = useState([]);
  const [exemptionReasons, setExemptionReasons] = useState({});
  const [bans, setBans] = useState([]);
  const [isOwner, setIsOwner] = useState(false);
  const [permissions, setPermissions] = useState({ view_users: false, ban_users: false, view_withdrawals: false });
  const [loading, setLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [creditBusyId, setCreditBusyId] = useState("");
  const [notes, setNotes] = useState({});
  const [creditForms, setCreditForms] = useState({});
  const [search, setSearch] = useState("");
  const [banReasons, setBanReasons] = useState({});
  const [withdrawalFilter, setWithdrawalFilter] = useState("all");
  const [openUserMenu, setOpenUserMenu] = useState("");
  const [activeUserAction, setActiveUserAction] = useState("");
  const [openWithdrawalMenu, setOpenWithdrawalMenu] = useState("");

  async function loadWithdrawals(canView = permissions.view_withdrawals) {
    if (!canView) { setItems([]); setLoading(false); return; }
    const { data, error: rpcError } = await supabase.rpc("admin_list_withdrawal_requests");
    if (rpcError) {
      setError("تعذر تحميل طلبات السحب. تحقق من صلاحيات المدير وإعداد قاعدة البيانات.");
      setItems([]);
    } else {
      setItems(data || []);
    }
    setLoading(false);
  }

  async function loadUsers(canView = permissions.view_users) {
    if (!canView) { setUsers([]); setUsersLoading(false); return; }
    setUsersLoading(true);
    const { data, error: rpcError } = await supabase.rpc("admin_list_users");
    if (rpcError) {
      setError("تعذر تحميل الحسابات. تأكد من تنفيذ ملف إدارة الحسابات والأرصدة في Supabase.");
      setUsers([]);
    } else {
      setUsers(data || []);
    }
    setUsersLoading(false);
  }

  async function loadOwnerControls(access = permissions) {
    const { data: authData } = await supabase.auth.getUser();
    const owner = authData?.user?.id === "759cc57e-4808-4513-9bbe-7d3772cd03a3";
    setIsOwner(owner);
    const { data: banData, error: banError } = access.view_users ? await supabase.rpc("admin_list_bans") : { data: [], error: null };
    if (banError) setError("تعذر تحميل قائمة الحظر.");
    else setBans(banData || []);
    if (owner) {
      const { data: exemptionData, error: exemptionError } = await supabase.rpc("admin_list_withdrawal_referral_exemptions");
      if (exemptionError) setError("تعذر تحميل استثناءات شرط الإحالات.");
      else setWithdrawalExemptions(exemptionData || []);
      const { data: adminData, error: adminError } = await supabase.rpc("admin_list_admins");
      if (adminError) setError("تعذر تحميل المشرفين.");
      else setAdmins(adminData || []);
    } else {
      setWithdrawalExemptions([]); setAdmins([]);
    }
  }

  async function refreshAll() {
    setError("");
    const { data: authData } = await supabase.auth.getUser();
    if (!authData?.user) { window.location.href = "/login"; return; }
    const owner = authData.user.id === "759cc57e-4808-4513-9bbe-7d3772cd03a3";
    const keys = ["view_users", "ban_users", "view_withdrawals"];
    const checks = await Promise.all(keys.map((key) => supabase.rpc("dz_has_admin_permission", { p_permission: key })));
    const next = Object.fromEntries(keys.map((key, index) => [key, owner || checks[index].data === true]));
    setPermissions(next); setIsOwner(owner);
    await Promise.all([loadWithdrawals(next.view_withdrawals), loadUsers(next.view_users), loadOwnerControls(next)]);
  }

  async function toggleBan(user) {
    const banned = bans.some((entry) => entry.user_id === user.user_id);
    const reason = (banReasons[user.user_id] || "").trim();
    if (!banned && reason.length < 3) {
      setError("اكتب سبب الحظر قبل تأكيده.");
      return;
    }
    const action = banned ? "إلغاء الحظر عن" : "حظر";
    if (!window.confirm(`هل تريد ${action} الحساب ${user.email || user.user_id}؟`)) return;
    const { error: banError } = await supabase.rpc("admin_set_user_ban", {
      input_user_id: user.user_id,
      input_ban: !banned,
      input_reason: banned ? null : reason
    });
    if (banError) { setError(banError.message || "تعذر تحديث حالة الحظر."); return; }
    await loadOwnerControls();
  }

  async function toggleWithdrawalExemption(user) {
    const current = withdrawalExemptions.some((entry) => entry.user_id === user.user_id);
    const reason = (exemptionReasons[user.user_id] || "").trim();
    if (!current && reason.length < 3) { setError("اكتب سبب منح استثناء شرط الإحالات (3 أحرف على الأقل)."); return; }
    if (!window.confirm(current ? "إلغاء استثناء شرط 5 إحالات لهذا المستخدم؟" : "منح هذا المستخدم حق تقديم طلب سحب دون شرط 5 إحالات؟")) return;
    const { error: actionError } = await supabase.rpc("admin_set_withdrawal_referral_exemption", {
      input_user_id: user.user_id, input_enabled: !current, input_reason: current ? null : reason
    });
    if (actionError) { setError(actionError.message || "تعذر تحديث استثناء السحب."); return; }
    setExemptionReasons((old) => ({ ...old, [user.user_id]: "" }));
    await loadOwnerControls();
  }

  async function toggleAdmin(user) {
    const current = admins.some((entry) => entry.user_id === user.user_id);
    if (!window.confirm(current ? "إزالة صلاحية المشرف من هذا الحساب؟" : "منح هذا الحساب صلاحية مشرف؟")) return;
    const { error: adminError } = await supabase.rpc("owner_set_admin", {
      input_user_id: user.user_id,
      input_make_admin: !current
    });
    if (adminError) { setError(adminError.message || "تعذر تحديث صلاحيات المشرف."); return; }
    await loadOwnerControls();
  }

  useEffect(() => {
    setPageView(new URLSearchParams(window.location.search).get("view") || "all");
    refreshAll();
  }, []);

  useEffect(() => {
    const requestId = new URLSearchParams(window.location.search).get("request");
    if (!requestId || !items.some((item) => item.id === requestId)) return;
    document.getElementById("withdrawal-" + requestId)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [items]);

  async function addCredit(user) {
    const form = creditForms[user.user_id] || {};
    const amount = Number(form.amount);
    const reason = (form.reason || "").trim();

    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
      setError("أدخل مبلغاً صحيحاً بين 1 و1,000,000 نقطة.");
      return;
    }
    if (reason.length < 3) {
      setError("اكتب سبب إضافة الرصيد (3 أحرف على الأقل).");
      return;
    }
    if (!window.confirm(`تأكيد إضافة ${amount.toLocaleString("en-US")} نقطة إلى حساب ${user.email || user.user_id}؟`)) return;

    setCreditBusyId(user.user_id);
    setError("");
    const { error: creditError } = await supabase.rpc("admin_add_user_credit", {
      input_user_id: user.user_id,
      input_amount: amount,
      input_reason: reason
    });
    setCreditBusyId("");
    if (creditError) {
      setError(creditError.message || "تعذرت إضافة الرصيد.");
      return;
    }
    setCreditForms((old) => ({ ...old, [user.user_id]: { amount: "", reason: "" } }));
    await loadUsers();
    window.alert("تمت إضافة الرصيد وتسجيل العملية في سجل المحفظة.");
  }

  async function process(id, status) {
    const confirmText = status === "paid"
      ? "تأكيد أن الدفع تم فعلياً؟ سيُسجّل خصم النقاط من محفظة المستخدم."
      : status === "approved"
        ? "هل تريد الموافقة على هذا الطلب؟"
        : "سيتم رفض الطلب وإرجاع النقاط المحجوزة تلقائياً إلى رصيد المستخدم. هل تريد المتابعة؟";
    if (!window.confirm(confirmText)) return;

    setBusyId(id);
    setError("");
    const { error: actionError } = await supabase.rpc("admin_process_withdrawal", {
      input_request_id: id,
      input_new_status: status,
      input_admin_note: notes[id] || null
    });
    setBusyId("");
    if (actionError) {
      setError(actionError.message || "تعذر تنفيذ الإجراء.");
      return;
    }
    await loadWithdrawals();
    if (status === "paid") await loadUsers();
  }

  const activeFilter = pageView === "all" || pageView === "users" ? "all" : pageView;
  const filteredWithdrawals = items.filter((item) => activeFilter === "all" || item.status === activeFilter);

  const filteredUsers = users.filter((user) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [user.email, user.full_name, user.username, user.phone, user.user_id]
      .some((value) => String(value || "").toLowerCase().includes(q));
  });

  if (loading && usersLoading) return <main className="container" style={{ paddingTop: 40 }}>جارٍ تحميل لوحة الإدارة...</main>;

  return (
    <main className="container admin-page" style={{ paddingTop: 25, maxWidth: 1100 }}>
      <header className="site-header admin-tools-header admin-topbar">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-outline" onClick={refreshAll}>تحديث البيانات</button>
          <Link href="/admin/messages" className="btn btn-outline">رسائل المستخدمين</Link>
          <Link href="/admin/notifications" className="btn btn-outline admin-notifications-shortcut">إرسال الإشعارات</Link>
          <Link href="/admin" className="btn btn-outline">مركز الإدارة</Link>
          <Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link>
        </div>
      </header>

      <section className="admin-hero">
        <p className="admin-kicker">DZ REWARDS / ADMINISTRATION</p>
        <h1>{pageView === "users" ? "الحسابات المسجلة" : labels[pageView] ? "طلبات " + labels[pageView] : "لوحة الإدارة"}</h1>
        <p>{pageView === "users" ? "عرض وإدارة حسابات المستخدمين المسجلين." : labels[pageView] ? "عرض طلبات السحب في هذه الحالة فقط." : "مركز موحد لإدارة المستخدمين والأرصدة وطلبات السحب والصلاحيات."}</p>
        {pageView !== "all" ? <a href="/admin/withdrawals" className="btn btn-outline">العودة إلى لوحة الإحصائيات</a> : null}
      </section>

      {error ? <section className="admin-alert" role="alert"><strong>تنبيه</strong><p>{error}</p></section> : null}

      {pageView === "all" && permissions.view_users && permissions.view_withdrawals ? <section className="admin-stats-grid" aria-label="ملخص طلبات السحب">
        <a href="/admin/withdrawals?view=users" className="admin-stat" style={{ display: "block", width: "100%", textAlign: "right", font: "inherit", cursor: "pointer", color: "inherit", textDecoration: "none" }}><span>إجمالي المستخدمين</span><strong>{users.length.toLocaleString("en-US")}</strong><small>اضغط لعرض الحسابات</small></a>
        <a href="/admin/withdrawals?view=pending" className="admin-stat" style={{ display: "block", width: "100%", textAlign: "right", font: "inherit", cursor: "pointer", color: "inherit", textDecoration: "none" }}><span>طلبات قيد المراجعة</span><strong>{items.filter((x) => x.status === "pending").length.toLocaleString("en-US")}</strong><small>اضغط لعرض الطلبات</small></a>
        <a href="/admin/withdrawals?view=approved" className="admin-stat" style={{ display: "block", width: "100%", textAlign: "right", font: "inherit", cursor: "pointer", color: "inherit", textDecoration: "none" }}><span>طلبات تمت الموافقة</span><strong>{items.filter((x) => x.status === "approved").length.toLocaleString("en-US")}</strong><small>بانتظار تأكيد الدفع</small></a>
        <a href="/admin/withdrawals?view=paid" className="admin-stat" style={{ display: "block", width: "100%", textAlign: "right", font: "inherit", cursor: "pointer", color: "inherit", textDecoration: "none" }}><span>طلبات مكتملة</span><strong>{items.filter((x) => x.status === "paid").length.toLocaleString("en-US")}</strong><small>تم تأكيد الدفع</small></a>
        <a href="/admin/withdrawals?view=rejected" className="admin-stat" style={{ display: "block", width: "100%", textAlign: "right", font: "inherit", cursor: "pointer", color: "inherit", textDecoration: "none" }}><span>طلبات مرفوضة</span><strong>{items.filter((x) => x.status === "rejected").length.toLocaleString("en-US")}</strong><small>طلبات تم رفضها</small></a>
      </section> : null}

      {pageView === "users" && isOwner ? (
        <section className="card" style={{ marginBottom: 22 }}>
          <h2>إدارة المشرفين ({admins.length})</h2>
          <p>هذه الصلاحية للمالك فقط. يمكنك منح مشرف أو إزالة صلاحياته من قائمة الحسابات أدناه.</p>
          {admins.map((admin) => <p key={admin.user_id}>{admin.email || admin.user_id} {admin.is_owner ? "— مالك المشروع" : "— مشرف"}</p>)}
        </section>
      ) : null}

      {pageView === "users" && permissions.view_users ? <section className="card" id="admin-users-list" style={{ marginBottom: 22, scrollMarginTop: 24 }}>
        <h2>الحسابات المسجلة ({users.length})</h2>
        <p>تظهر هنا حسابات المستخدمين المسجلين. إضافة الرصيد تُسجّل كعملية credit في سجل المحفظة، ولا تغيّر قاعدة الرصيد مباشرة.</p>
        <label htmlFor="admin-user-search">بحث باسم المستخدم أو البريد أو الهاتف أو UUID</label>
        <input id="admin-user-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="اسم المستخدم أو البريد أو UUID..." />
        {usersLoading ? <p>جارٍ تحميل الحسابات...</p> : filteredUsers.length === 0 ? <p>لا توجد حسابات مطابقة.</p> : (
          <div style={{ overflowX: "auto" }}>
            <div className="admin-user-list">
            {filteredUsers.map((user) => {
              const form = creditForms[user.user_id] || {};
              const banned = bans.some((entry) => entry.user_id === user.user_id);
              const admin = admins.some((entry) => entry.user_id === user.user_id);
              const withdrawalExempt = withdrawalExemptions.some((entry) => entry.user_id === user.user_id);
              const menuOpen = openUserMenu === user.user_id;
              return (
                <article key={user.user_id} className="admin-user-row">
                  <div className="admin-user-main">
                    <div className="admin-user-avatar">{String(user.full_name || user.username || user.email || "U").trim().charAt(0).toUpperCase()}</div>
                    <div className="admin-user-identity">
                      <strong>{user.full_name || user.username || "مستخدم دون اسم"}</strong>
                      <span className="admin-user-handle">@{user.username || "غير محدد"}</span>
                      <span className="admin-user-email" dir="ltr">{user.email || "بلا بريد إلكتروني"}</span>
                    </div>
                    <div className="admin-user-balance"><strong>{Number(user.balance_points || 0).toLocaleString("en-US", { maximumFractionDigits: 4 })}</strong><span>نقطة</span></div>
                    <div className="admin-user-state"><span className={banned ? "admin-user-badge banned" : "admin-user-badge"}>{banned ? "محظور" : "نشط"}</span>{admin ? <span className="admin-user-role">مشرف</span> : null}{withdrawalExempt ? <span className="admin-user-role">مستثنى من شرط الإحالات</span> : null}</div>
                    <div className="admin-user-menu-wrap">
                      <button type="button" className={menuOpen ? "admin-kebab active" : "admin-kebab"} aria-label="إعدادات المستخدم" aria-expanded={menuOpen} onClick={() => { setOpenUserMenu(menuOpen ? "" : user.user_id); setActiveUserAction(""); }}><span>⋮</span></button>
                      {menuOpen ? (
                        <div className="admin-user-menu">
                          <div className="admin-user-menu-title">إجراءات الحساب</div>
                          <div className="admin-user-meta"><span>الهاتف</span><b dir="ltr">{user.phone || "غير مسجل"}</b></div>
                          <div className="admin-user-meta"><span>تاريخ التسجيل</span><b>{user.registered_at ? new Date(user.registered_at).toLocaleDateString("ar-DZ") : "غير متوفر"}</b></div>
                          <div className="admin-user-id"><small>معرف الحساب UUID</small><code dir="ltr">{user.user_id}</code><button type="button" onClick={() => { navigator.clipboard?.writeText(user.user_id); window.alert("تم نسخ معرف المستخدم"); }}>نسخ المعرف</button></div>
                          <div className="admin-user-menu-divider"></div>
                          {isOwner ? <button type="button" className="admin-menu-action primary" onClick={() => setActiveUserAction(activeUserAction === user.user_id + ":credit" ? "" : user.user_id + ":credit")}>＋ زيادة نقاط المستخدم</button> : null}
                          {isOwner ? <button type="button" className="admin-menu-action" onClick={() => setActiveUserAction(activeUserAction === user.user_id + ":withdrawal-exemption" ? "" : user.user_id + ":withdrawal-exemption")}>{withdrawalExempt ? "إلغاء استثناء شرط 5 إحالات" : "منح السحب دون 5 إحالات"}</button> : null}
                          {isOwner && activeUserAction === user.user_id + ":withdrawal-exemption" ? <div className="admin-action-form">
                            {!withdrawalExempt ? <><label htmlFor={"exemption-reason-" + user.user_id}>سبب الاستثناء</label><input id={"exemption-reason-" + user.user_id} value={exemptionReasons[user.user_id] || ""} maxLength={500} placeholder="اكتب سبب منح الاستثناء" onChange={(e) => setExemptionReasons((old) => ({ ...old, [user.user_id]: e.target.value }))} /></> : <p className="admin-action-hint">سيعود شرط 5 إحالات لهذا المستخدم.</p>}
                            <button className="admin-menu-action primary" onClick={() => toggleWithdrawalExemption(user)}>{withdrawalExempt ? "تأكيد إلغاء الاستثناء" : "تأكيد منح الاستثناء"}</button>
                          </div> : null}
                          {activeUserAction === user.user_id + ":credit" ? <div className="admin-action-form">
                            <label htmlFor={"credit-amount-" + user.user_id}>عدد النقاط</label>
                            <input id={"credit-amount-" + user.user_id} type="number" min="1" max="1000000" step="1" value={form.amount || ""} placeholder="مثال: 500" onChange={(e) => setCreditForms((old) => ({ ...old, [user.user_id]: { ...old[user.user_id], amount: e.target.value } }))} />
                            <input aria-label="سبب إضافة الرصيد" value={form.reason || ""} maxLength={200} placeholder="سبب إضافة الرصيد" onChange={(e) => setCreditForms((old) => ({ ...old, [user.user_id]: { ...old[user.user_id], reason: e.target.value } }))} />
                            <button className="admin-menu-action primary" disabled={creditBusyId === user.user_id} onClick={() => addCredit(user)}>{creditBusyId === user.user_id ? "جارٍ الإضافة..." : "تأكيد إضافة الرصيد"}</button>
                          </div> : null}
                          {permissions.ban_users ? <button type="button" className="admin-menu-action danger" onClick={() => setActiveUserAction(activeUserAction === user.user_id + ":ban" ? "" : user.user_id + ":ban")}>{banned ? "إلغاء حظر المستخدم" : "حظر المستخدم"}</button> : null}
                          {permissions.ban_users && activeUserAction === user.user_id + ":ban" ? <div className="admin-action-form">
                            {!banned ? <><label htmlFor={"ban-reason-" + user.user_id}>سبب الحظر</label><input id={"ban-reason-" + user.user_id} value={banReasons[user.user_id] || ""} maxLength={500} placeholder="اكتب سبب الحظر" onChange={(e) => setBanReasons((old) => ({ ...old, [user.user_id]: e.target.value }))} /></> : <p className="admin-action-hint">سيتم إلغاء الحظر المسجل لهذا الحساب.</p>}
                            <button className="admin-menu-action" onClick={() => toggleBan(user)}>{banned ? "تأكيد إلغاء الحظر" : "تأكيد الحظر"}</button>
                          </div> : null}
                          {isOwner ? <button type="button" className="admin-menu-action" onClick={() => toggleAdmin(user)}>{admin ? "إزالة صلاحية المشرف" : "تعيين مشرف"}</button> : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
            </div>
          </div>
        )}
      </section> : null}

      {labels[pageView] && permissions.view_withdrawals ? <section className="card" id="admin-withdrawal-list" style={{ scrollMarginTop: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2>طلبات السحب ({filteredWithdrawals.length})</h2>
          
        </div>
        {filteredWithdrawals.length === 0 ? <p>{withdrawalFilter === "pending" ? "لا توجد طلبات قيد المراجعة حالياً." : "لا توجد طلبات ضمن هذه الحالة."}</p> : filteredWithdrawals.map((item) => (
          <article key={item.id} id={"withdrawal-" + item.id} className="admin-withdrawal-card">
            <div className="admin-withdrawal-main">
              <div className="admin-withdrawal-top">
                <strong className="admin-request-amount">{Number(item.amount_points).toLocaleString("en-US")} نقطة</strong>
                <strong className={"admin-status status-" + item.status}>{labels[item.status] || item.status}</strong>
              </div>
              <p className="admin-request-id">معرف المستخدم: <b dir="ltr">{item.user_id}</b></p>
              <p>طريقة الدفع: {item.payout_method === "baridimob" ? "بريدي موب" : "فليكسي"}</p>
              <p>بيانات الاستلام: <b dir="ltr">{item.payout_details}</b></p>
              <small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
              <label htmlFor={"note-" + item.id} className="admin-withdrawal-note-label">ملاحظة إدارية</label>
              <input id={"note-" + item.id} value={notes[item.id] || ""} onChange={(e) => setNotes((old) => ({ ...old, [item.id]: e.target.value }))} maxLength={500} placeholder="أضف ملاحظة داخلية (اختياري)" />
            </div>
            {isOwner && (item.status === "pending" || item.status === "approved") ? (
              <div className="admin-withdrawal-actions">
                {item.status === "pending" ? <button className="admin-menu-action primary" disabled={busyId === item.id} onClick={() => process(item.id, "approved")}>{busyId === item.id ? "جارٍ التنفيذ..." : "الموافقة على الطلب"}</button> : null}
                <button className="admin-menu-action danger" disabled={busyId === item.id} onClick={() => process(item.id, "rejected")}>{busyId === item.id ? "جارٍ التنفيذ..." : "رفض الطلب وإرجاع النقاط"}</button>
                {item.status === "approved" ? <button className="admin-menu-action primary" disabled={busyId === item.id} onClick={() => process(item.id, "paid")}>تأكيد الدفع الفعلي</button> : null}
              </div>
            ) : <p className="admin-action-hint">{item.status === "rejected" ? "تم رفض الطلب وإرجاع النقاط إلى رصيد المستخدم." : "تم تأكيد دفع هذا الطلب."}</p>}
          </article>
        ))}
      </section> : null}
    </main>
  );
}
