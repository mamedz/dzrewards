"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function NotificationsPage() {
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [deleting,setDeleting]=useState(false);
  const [confirmDelete,setConfirmDelete]=useState(false);
  async function load() {
    setLoading(true); setError("");
    const {data:auth}=await supabase.auth.getUser();
    if(!auth?.user){ window.location.href="/login"; return; }
    const {data,error}=await supabase.from("user_notifications").select("id,title,message,notification_type,is_read,created_at").eq("user_id",auth.user.id).order("created_at",{ascending:false}).limit(100);
    if(error) setError("تعذر تحميل الإشعارات. حاول تحديث الصفحة.");
    else setItems(data||[]);
    setLoading(false);
  }
  useEffect(()=>{load();},[]);
  async function markRead(item) {
    if(item.is_read) return;
    const {error}=await supabase.from("user_notifications").update({is_read:true}).eq("id",item.id);
    if(!error) setItems(old=>old.map(x=>x.id===item.id?{...x,is_read:true}:x));
  }
  async function markAll() {
    const {data:auth}=await supabase.auth.getUser();
    if(!auth?.user) return;
    const {error}=await supabase.from("user_notifications").update({is_read:true}).eq("user_id",auth.user.id).eq("is_read",false);
    if(error) setError("تعذر تحديث حالة الإشعارات.");
    else setItems(old=>old.map(x=>({...x,is_read:true})));
  }
  async function deleteAll() {
    if (!items.length || deleting) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true); setError("");
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth?.user) {
      setDeleting(false);
      setError("انتهت جلسة الدخول. سجّل الدخول مجدداً ثم حاول.");
      return;
    }
    const { data: deletedRows, error } = await supabase.from("user_notifications")
      .delete().eq("user_id", auth.user.id).select("id");
    if (error) {
      console.error("Notification deletion failed:", error);
      setError("تعذر حذف الإشعارات: " + (error.message || "خطأ غير معروف"));
    } else if (!deletedRows?.length) {
      setError("لم يتم حذف أي إشعار. حدّث الصفحة وحاول مجدداً.");
    } else {
      setItems(old => old.filter(item => !deletedRows.some(row => row.id === item.id)));
      setConfirmDelete(false);
    }
    setDeleting(false);
  }

  const unread=items.filter(x=>!x.is_read).length;
  return <main className="container" style={{maxWidth:900,paddingTop:28,minHeight:"70vh"}}>
    <header className="site-header"><Link href="/" className="logo">DZ <span style={{color:"var(--gold)"}}>REWARDS</span></Link><Link href="/dashboard" className="btn btn-outline">لوحة المستخدم</Link></header>
    <section className="hero" style={{marginTop:20}}><p>مركز التنبيهات</p><h1>إشعاراتك 🔔</h1><p>تابع تحديثات حسابك والمكافآت والمهام.</p></section>
    <section className="card" style={{marginTop:20}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><h2>كل الإشعارات ({items.length})</h2><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn btn-outline" onClick={markAll} disabled={!unread}>تحديد الكل كمقروء</button>{confirmDelete?<button className="btn btn-outline" onClick={()=>setConfirmDelete(false)} disabled={deleting}>إلغاء</button>:null}<button className="btn" onClick={deleteAll} disabled={!items.length||deleting} style={{background:"#9f3030",borderColor:"#9f3030",color:"#fff"}}>{deleting?"جارٍ الحذف...":confirmDelete?"تأكيد حذف جميع الإشعارات":"حذف جميع الإشعارات"}</button></div></div>
      {error?<p role="alert">{error}</p>:null}
      {loading?<p>جارٍ تحميل الإشعارات...</p>:items.length===0?<p>لا توجد إشعارات حتى الآن. ستظهر هنا تحديثات حسابك عند ورودها.</p>:<div style={{display:"grid",gap:12,marginTop:16}}>
        {items.map(item=><article key={item.id} onClick={()=>markRead(item)} style={{padding:16,borderRadius:14,border:"1px solid var(--border, #294438)",background:item.is_read?"transparent":"rgba(35,190,115,.09)",cursor:"pointer"}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong>{item.notification_type==="task_completed"?"✅ ":"🔔 "}{item.title}</strong><small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small></div>
          <p style={{margin:"10px 0 0",lineHeight:1.9}}>{item.message}</p>
          {!item.is_read?<small style={{color:"#35c982"}}>جديد · اضغط لتحديده كمقروء</small>:null}
        </article>)}
      </div>}
    </section>
  </main>;
}
