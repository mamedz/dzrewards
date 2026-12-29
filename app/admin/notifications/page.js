"use client";
import { useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { BrandLogo } from "../../../components/BrandProvider";

export default function AdminNotificationsPage(){
 const [users,setUsers]=useState([]),[selected,setSelected]=useState([]),[search,setSearch]=useState("");
 const [title,setTitle]=useState("إشعار من DZ Rewards"),[message,setMessage]=useState("");
 const [target,setTarget]=useState("all"),[loading,setLoading]=useState(true),[sending,setSending]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[canViewUsers,setCanViewUsers]=useState(false);
 useEffect(()=>{(async()=>{const {data:canNotify,error:notifyError}=await supabase.rpc("dz_has_admin_permission",{p_permission:"manage_notifications"});if(notifyError||canNotify!==true){window.location.href="/admin";return;}const {data:canView,error:viewError}=await supabase.rpc("dz_has_admin_permission",{p_permission:"view_users"});if(viewError){setError("تعذر التحقق من صلاحية عرض المستخدمين.");setLoading(false);return;}setCanViewUsers(canView===true);if(canView===true){const {data,error}=await supabase.rpc("admin_list_users");if(error)setError("تعذر تحميل قائمة المستخدمين.");else setUsers(data||[]);}setLoading(false);})();},[]);
 const filtered=useMemo(()=>users.filter(u=>[u.email,u.full_name,u.username,u.user_id].some(v=>String(v||"").toLowerCase().includes(search.toLowerCase().trim()))),[users,search]);
 function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 async function send(){
  if(!title.trim()||!message.trim()){setError("أدخل عنوان الإشعار ونصه.");return;}
  if(target==="selected"&&!canViewUsers){setError("تحتاج إلى صلاحية عرض المستخدمين لاختيار مستلمين محددين.");return;}\n  if(target==="selected"&&!selected.length){setError("اختر مستخدماً واحداً على الأقل.");return;}
  const count=target==="all"?(canViewUsers?users.length:null):selected.length;
  if(!window.confirm(target==="all"?(count===null?"إرسال الإشعار إلى جميع المستخدمين؟":`إرسال هذا الإشعار إلى ${count} مستخدم؟`):`إرسال هذا الإشعار إلى ${count} مستخدم؟`))return;
  setSending(true);setError("");setNotice("");
  const {data,error}=await supabase.rpc("admin_send_notification",{p_title:title.trim(),p_message:message.trim(),p_user_ids:target==="all"?null:selected});
  setSending(false);
  if(error){setError(error.message||"تعذر إرسال الإشعار.");return;}
  setNotice(`تم إرسال الإشعار بنجاح إلى ${data} مستخدم.`);setMessage("");setSelected([]);
 }
 return <main className="container" style={{maxWidth:1000,paddingTop:28,minHeight:"70vh"}}>
  <header className="site-header"><Link href="/" className="logo"><BrandLogo className="global-brand-logo" alt="DZ Rewards" /></Link><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></header>
  <section className="admin-hero"><p className="admin-kicker">DZ REWARDS / NOTIFICATIONS</p><h1>مركز إرسال الإشعارات</h1><p>أرسل إعلاناً عاماً أو رسالة موجهة إلى مستخدمين تختارهم.</p></section>
  <section className="card" style={{marginTop:20}}>
   <h2>إنشاء إشعار جديد</h2>
   <label>عنوان الإشعار</label><input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} placeholder="مثال: تحديث جديد في المنصة"/>
   <label style={{display:"block",marginTop:14}}>نص الإشعار</label><textarea value={message} maxLength={2000} rows={5} onChange={e=>setMessage(e.target.value)} placeholder="اكتب تفاصيل الإشعار بوضوح..." style={{width:"100%",marginTop:8}}/>
   <div style={{display:"flex",gap:18,flexWrap:"wrap",marginTop:16}}>
    <label><input type="radio" checked={target==="all"} onChange={()=>setTarget("all")}/> جميع المستخدمين ({users.length})</label>
    {canViewUsers?<label><input type="radio" checked={target==="selected"} onChange={()=>setTarget("selected")}/> مستخدمون محددون ({selected.length})</label>:<small>اختيار مستخدمين محددين يتطلب صلاحية عرض المستخدمين.</small>}
   </div>
   {target==="selected"?<div style={{marginTop:18}}>
    <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ابحث بالاسم أو البريد أو UUID..." style={{width:"100%"}}/>
    <div style={{display:"flex",gap:8,margin:"12px 0",flexWrap:"wrap"}}><button type="button" className="btn btn-outline" onClick={()=>setSelected(old=>Array.from(new Set([...old,...filtered.map(u=>u.user_id)])))}>تحديد نتائج البحث</button><button type="button" className="btn btn-outline" onClick={()=>setSelected([])}>إلغاء التحديد</button></div>
    <div style={{maxHeight:330,overflowY:"auto",display:"grid",gap:8}}>
     {filtered.map(u=><label key={u.user_id} style={{display:"flex",gap:10,alignItems:"center",padding:10,border:"1px solid #294438",borderRadius:10}}><input type="checkbox" checked={selected.includes(u.user_id)} onChange={()=>toggle(u.user_id)}/><span><strong>{u.full_name||u.username||"مستخدم"}</strong><small style={{display:"block"}}>{u.email||u.user_id}</small></span></label>)}
    </div>
   </div>:null}
   {error?<p role="alert" style={{color:"#e88"}}>{error}</p>:null}{notice?<p role="status" style={{color:"#35c982"}}>{notice}</p>:null}
   <button className="btn" style={{marginTop:18}} disabled={loading||sending||(target==="selected"&&!users.length)} onClick={send}>{sending?"جارٍ الإرسال...":target==="all"?"إرسال إلى جميع المستخدمين":"إرسال إلى المستخدمين المحددين"}</button>
   {loading?<p>جارٍ تحميل المستخدمين...</p>:null}
  </section>
 </main>;
}
