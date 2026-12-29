"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const placements = [
  ["home_mid","وسط الصفحة الرئيسية","بعد قسم كيف تعمل المنصة"],
  ["home_bottom","أسفل الصفحة الرئيسية","قبل قسم التعريف أو أسفل المحتوى"],
  ["offers_top","أعلى صفحة العروض","بعد مقدمة الصفحة وقبل قائمة العروض؛ الإعلانات الخارجية فقط حتى مراجعة سياسة AdSense"],
  ["dashboard_bottom","أسفل لوحة المستخدم","قبل تذييل لوحة المستخدم؛ الإعلانات الخارجية فقط حتى مراجعة سياسة AdSense"],
];
const blank = (key) => ({ placement_key:key,label:"",network_type:"adsense",publisher_id:"ca-pub-6248505352568833",ad_slot:"",iframe_url:"",device_target:"all",is_enabled:false });

export default function AdminAdsPage(){
  const [rows,setRows]=useState({});
  const [forms,setForms]=useState({});
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  useEffect(()=>{
    let active=true;
    (async()=>{
      const {data:user}=await supabase.auth.getUser();
      if(!user?.user){window.location.href="/login";return;}
      const {data:allowed,error:authError}=await supabase.rpc("dz_has_admin_permission",{p_permission:"manage_ads"});
      if(authError||allowed!==true){window.location.href="/admin";return;}
      const {data,error:loadError}=await supabase.rpc("admin_list_dz_ad_placements");
      if(!active)return;
      if(loadError){setError("تعذر تحميل إعدادات الإعلانات. قد تحتاج قاعدة البيانات إلى تحديث.");}
      else{
        const map={};(data||[]).forEach(row=>{map[row.placement_key]=row;});
        setRows(map);
        const next={};placements.forEach(([key])=>{next[key]={...blank(key),...(map[key]||{})};});
        setForms(next);
      }
      setLoading(false);
    })();
    return()=>{active=false;};
  },[]);

  function change(key,field,value){setForms(old=>({...old,[key]:{...old[key],[field]:value}}));}
  async function save(key){
    const f=forms[key];if(!f)return;
    setSaving(key);setError("");setNotice("");
    const {error}=await supabase.rpc("admin_save_dz_ad_placement",{
      p_placement_key:key,p_label:f.label||placements.find(x=>x[0]===key)?.[1],
      p_network_type:f.network_type,p_publisher_id:f.network_type==="adsense"?f.publisher_id:null,
      p_ad_slot:f.network_type==="adsense"?f.ad_slot:null,p_iframe_url:f.network_type==="iframe"?f.iframe_url:null,
      p_device_target:f.device_target,p_is_enabled:f.is_enabled
    });
    setSaving("");
    if(error){setError(error.message);return;}
    setNotice("تم حفظ إعدادات موضع الإعلان. تفعيل العرض يتطلب أيضاً أن تكون الوحدة مقبولة ومتاحة لدى الشبكة.");
    setRows(old=>({...old,[key]:{...f}}));
  }

  return <main className="container" style={{maxWidth:1050,paddingTop:28,paddingBottom:60,minHeight:"70vh"}}>
    <header className="site-header"><Link href="/" className="logo">DZ <span style={{color:"var(--gold)"}}>REWARDS</span></Link><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></header>
    <section className="admin-hero" style={{marginTop:20}}><p className="admin-kicker">DZ REWARDS / AD MANAGEMENT</p><h1>إدارة الإعلانات</h1><p>إعداد وحدات AdSense أو روابط إعلانات خارجية متوافقة مع العرض داخل إطار، والتحكم في كل موضع وجهاز بشكل مستقل.</p></section>
    <div className="card" style={{marginTop:18}}>
      <strong>مهم قبل التفعيل</strong>
      <p style={{lineHeight:1.8,color:"var(--muted)"}}>لا تكافئ المستخدمين بالنقاط مقابل مشاهدة إعلانات AdSense أو النقر عليها. لا تستخدم إطارات أو نقرات مصطنعة. موضعا العروض ولوحة المستخدم يعرضان روابط التضمين الخارجية فقط حالياً؛ تم حجب AdSense فيهما احتياطياً بسبب طبيعة الزيارات التحفيزية. أكواد الشبكات التي تتطلب JavaScript مخصصاً لا تُلصق هنا؛ استخدم رابط تضمين رسمي HTTPS إذا كانت الشبكة توفره.</p>
    </div>
    {error?<p role="alert" style={{color:"#f99"}}>{error}</p>:null}
    {notice?<p role="status" style={{color:"var(--green)"}}>{notice}</p>:null}
    {loading?<p>جارٍ تحميل مواضع الإعلانات...</p>:<div style={{display:"grid",gap:16,marginTop:18}}>
      {placements.map(([key,title,description])=>{
        const f=forms[key]||blank(key);
        return <section className="card" key={key} style={{display:"grid",gap:12}}>
          <div><h2 style={{margin:"0 0 5px"}}>{title}</h2><small style={{color:"var(--muted)"}}>{description}</small><p style={{margin:"8px 0 0",fontSize:12,color:"var(--muted)"}}>المعرّف: {key}</p></div>
          <label>اسم موضع الإعلان<input value={f.label||""} maxLength={120} onChange={e=>change(key,"label",e.target.value)} placeholder={title}/></label>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
            <label>مصدر الإعلان<select value={f.network_type} onChange={e=>change(key,"network_type",e.target.value)}><option value="adsense">Google AdSense</option><option value="iframe">شبكة أخرى (رابط تضمين)</option></select></label>
            <label>الأجهزة<select value={f.device_target} onChange={e=>change(key,"device_target",e.target.value)}><option value="all">الهاتف والحاسوب</option><option value="mobile">الهاتف فقط</option><option value="desktop">الحاسوب فقط</option></select></label>
          </div>
          {f.network_type==="adsense"?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
            <label>Publisher ID<input value={f.publisher_id||""} readOnly aria-readonly="true"/><small style={{color:"var(--muted)"}}>يُستخدم معرّف الناشر المعتمد للموقع نفسه في جميع وحدات AdSense.</small></label>
            <label>Ad Slot ID<input inputMode="numeric" value={f.ad_slot||""} onChange={e=>change(key,"ad_slot",e.target.value.trim())} placeholder="رقم الوحدة الإعلانية"/></label>
          </div>:<label>رابط التضمين HTTPS<input type="url" value={f.iframe_url||""} onChange={e=>change(key,"iframe_url",e.target.value.trim())} placeholder="https://..."/></label>}
          <label style={{display:"flex",alignItems:"center",gap:10}}><input type="checkbox" checked={!!f.is_enabled} onChange={e=>change(key,"is_enabled",e.target.checked)}/> تفعيل هذا الموضع</label>
          <div style={{display:"flex",gap:9,flexWrap:"wrap",alignItems:"center"}}><button className="btn" disabled={saving===key} onClick={()=>save(key)}>{saving===key?"جارٍ الحفظ...":"حفظ إعدادات الموضع"}</button><span style={{fontSize:12,color:"var(--muted)"}}>{rows[key]?.is_enabled?"محفوظ ومفعّل":rows[key]?"محفوظ ومتوقف":"لم يُحفظ بعد"}</span></div>
        </section>;
      })}
    </div>}
    <section className="card" style={{marginTop:18}}>
      <h2>أماكن العرض</h2>
      <p style={{lineHeight:1.8,color:"var(--muted)"}}>موضعا الصفحة الرئيسية مرتبطان. كما تم ربط أعلى صفحة العروض وأسفل لوحة المستخدم؛ ويُسمح فيهما حالياً بإعلانات التضمين الخارجية فقط، بينما يبقى AdSense محصوراً في مواضع الصفحة الرئيسية لحماية الحساب من الزيارات التحفيزية.</p>
    </section>
  </main>;
}
