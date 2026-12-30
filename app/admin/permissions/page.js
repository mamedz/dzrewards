"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";
const groups = [
  { title: "المستخدمون والحماية", items: [
    ["view_users","عرض المستخدمين"],["edit_users","تعديل بيانات المستخدمين"],["ban_users","الحظر وفك الحظر (يتطلب عرض المستخدمين)"]
  ]},
  { title: "الأموال والنقاط", items: [
    ["view_withdrawals","عرض طلبات السحب"],["receive_transaction_notifications","استلام إشعارات معاملات المستخدمين"]
  ]},
  { title: "المهام والعروض", items: [
    ["manage_tasks","إنشاء وتعديل المهام"],["review_tasks","عرض إثباتات المهام"],["view_offer_progress","تقارير تقدم العروض"],["manage_offer_sources","إدارة مصادر العروض"]
  ]},
  { title: "الموقع والتصميم", items: [
    ["manage_design","تعديل التصميم"],["manage_brand","الهوية والشعار"],["manage_banners","البنرات"],["manage_site_settings","إعدادات الموقع"],["manage_ads","إدارة مصادر الإعلانات وأماكن عرضها"]
  ]},
  { title: "التواصل والمجتمع", items: [
    ["manage_notifications","إرسال الإشعارات"],["manage_messages","مراسلة المستخدمين"],["moderate_community","إدارة المجتمع"],["manage_support","تذاكر الدعم"]
  ]},
  { title: "التقارير والتشغيل", items: [
    ["view_reports","التقارير العامة"],["view_financial_reports","التقارير المالية"],["view_visitor_reports","تقارير الزوار"],["view_security_events","الأحداث الأمنية"],["view_audit_log","سجل نشاط الإدارة"],["manage_security","إعدادات الحماية"],["manage_maintenance","وضع الصيانة"],["view_health","صحة الموقع"]
  ]},
  { title: "النمو والمكافآت", items: [
    ["manage_rewards","المكافآت والمستويات"],["manage_levels","المستويات والشارات"],["manage_competitions","المسابقات"],["manage_coupons","الكوبونات"],["manage_campaigns","الحملات التسويقية"]
  ]}
];

export default function AdminPermissionsPage() {
  const [isOwner,setIsOwner]=useState(false),[rows,setRows]=useState([]),[selected,setSelected]=useState(""),[keys,setKeys]=useState([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const current=useMemo(()=>rows.find(x=>x.user_id===selected),[rows,selected]);
  async function load(){
    setLoading(true);setError("");
    const {data:auth}=await supabase.auth.getUser();
    if(auth?.user?.id!==OWNER_ID){window.location.replace("/admin");return;}
    setIsOwner(true);
    const {data,error}=await supabase.rpc("owner_list_admin_permissions");
    if(error){setError(error.message);setRows([]);}else{setRows(data||[]);}
    setLoading(false);
  }
  useEffect(()=>{load();},[]);
  function choose(id){const row=rows.find(x=>x.user_id===id);setSelected(id);setKeys(row?.permission_keys||[]);setNotice("");}
  function toggle(key){
    setKeys(old=>{
      if(key==="ban_users"){
        return old.includes(key)?old.filter(x=>x!==key):[...new Set([...old,"view_users",key])];
      }
      if(key==="view_users"&&old.includes("view_users")){
        return old.filter(x=>x!=="view_users"&&x!=="ban_users");
      }
      return old.includes(key)?old.filter(x=>x!==key):[...old,key];
    });
  }
  async function save(){if(!selected)return;setSaving(true);setError("");setNotice("");const {error}=await supabase.rpc("owner_set_admin_permissions",{p_user_id:selected,p_permission_keys:keys});setSaving(false);if(error){setError(error.message);return;}setNotice("تم حفظ صلاحيات المشرف.");await load();}
  async function clear(){if(!selected||!window.confirm("سحب جميع صلاحيات هذا المشرف؟"))return;setSaving(true);const {error}=await supabase.rpc("owner_remove_admin_permissions",{p_user_id:selected});setSaving(false);if(error){setError(error.message);return;}setKeys([]);setNotice("تم سحب جميع الصلاحيات.");await load();}
  if(loading)return <main className="container" style={{paddingTop:40}}>جارٍ تحميل صلاحيات المشرفين...</main>;
  if(!isOwner)return null;
  return <main className="container" style={{maxWidth:1050,paddingTop:26,minHeight:"70vh"}}>
    <header className="site-header"><Link href="/" className="logo">DZ <span style={{color:"var(--gold)"}}>REWARDS</span></Link><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></header>
    <section className="admin-hero"><p className="admin-kicker">OWNER CONTROL / ACCESS</p><h1>إدارة صلاحيات المشرفين</h1><p>اختر مشرفاً وحدد صلاحياته بشكل مستقل. لا يحصل المشرف على أي صلاحية تلقائياً.</p></section>
    {error?<p role="alert" style={{color:"#f99"}}>{error}</p>:null}{notice?<p role="status" style={{color:"#36d889"}}>{notice}</p>:null}
    <section className="card" style={{marginTop:18,padding:18}}>
      <label>المشرف<select value={selected} onChange={e=>choose(e.target.value)} style={{display:"block",width:"100%",marginTop:8}}><option value="">اختر مشرفاً</option>{rows.map(r=><option key={r.user_id} value={r.user_id}>{r.email||r.user_id}</option>)}</select></label>
      {!rows.length?<p>لا يوجد مشرفون حالياً. أضف مشرفاً أولاً من قسم المستخدمين وطلبات السحب.</p>:null}
      {current?<>
        <p style={{color:"var(--muted)"}}>الصلاحيات المحددة: {keys.length}</p><p className="admin-action-hint">الحظر يحتاج صلاحية عرض المستخدمين حتى يتمكن المشرف من اختيار الحساب. إضافة النقاط ومعالجة السحوبات تبقيان للمالك فقط ولا يمكن تفويضهما حالياً.</p>
        {groups.map(g=><section key={g.title} style={{marginTop:18}}><h2>{g.title}</h2><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,230px),1fr))",gap:10}}>{g.items.map(([key,label])=><label key={key} className="card" style={{padding:12,display:"flex",alignItems:"center",gap:10}}><input type="checkbox" checked={keys.includes(key)} onChange={()=>toggle(key)}/>{label}</label>)}</div></section>)}
        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:20}}><button className="btn btn-primary" disabled={saving} onClick={save}>{saving?"جارٍ الحفظ...":"حفظ الصلاحيات"}</button><button className="btn btn-outline" disabled={saving} onClick={clear}>سحب جميع الصلاحيات</button></div>
      </>:null}
    </section>
  </main>;
}
