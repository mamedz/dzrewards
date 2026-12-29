"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../../lib/supabase";

const pages = [
  ["/", "الصفحة الرئيسية"],
  ["/dashboard", "لوحة المستخدم"],
  ["/offers", "العروض"],
  ["/tasks", "المهام"],
  ["/wallet", "المحفظة"],
  ["/withdrawals", "السحب"],
  ["/referrals", "الإحالات"],
  ["/community", "المجتمع"],
  ["/profile", "الملف الشخصي"],
  ["/notifications", "الإشعارات"],
  ["/login", "تسجيل الدخول"],
  ["/register", "إنشاء حساب"],
  ["/forgot-password", "نسيت كلمة المرور"],
  ["/reset-password", "إعادة تعيين كلمة المرور"],
  ["/about", "من نحن"],
  ["/contact", "اتصل بنا"],
  ["/support", "الدعم الفني"],
  ["/privacy", "سياسة الخصوصية"],
  ["/terms", "شروط الاستخدام"],
  ["/admin", "لوحة الإدارة الرئيسية"],
  ["/admin/withdrawals", "إدارة طلبات السحب"],
  ["/admin/tasks", "إدارة المهام"],
  ["/admin/offer-progress", "متابعة تقدم العروض"],
  ["/admin/banners", "إدارة البنرات"],
  ["/admin/brand", "إدارة الشعار والهوية"],
  ["/admin/notifications", "إدارة الإشعارات"],
  ["/admin/messages", "رسائل الإدارة"],
  ["/admin/design", "استوديو تصميم الموقع"],
  ["/admin/design/pages", "محرر الصفحات"],
  ["/admin/registration", "إعدادات إنشاء الحساب"],
];
const defaults = { label:"", pageTitle:"", pageDescription:"", visible:true, bg:"", surface:"", green:"", gold:"", contentWidth:"1180", radius:"16" };
const iconDefaults = { "/":"🏠", "/offers":"🎁", "/tasks":"📋", "/wallet":"👛", "/withdrawals":"💸", "/referrals":"👥", "/dashboard":"📊", "/profile":"👤", "/community":"💬", "/about":"ℹ️", "/contact":"✉️", "/support":"🛟", "/notifications":"🔔" };
const iconOptions = ["🏠","🎁","📋","👛","💸","👥","📊","👤","💬","🔔","✉️","🛟","ℹ️","⚙️","⭐","🔒","📄","🎯","💎","🔹"];
const baseMenu = pages.slice(0,9).map(([href,label],i)=>({href,label,icon:iconDefaults[href]||"🔹",visible:true,order:i+1}));

export default function PageEditor() {
  const [selected,setSelected]=useState("/");
  const [configs,setConfigs]=useState({});
  const [menu,setMenu]=useState(baseMenu);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const config=useMemo(()=>({...defaults,...(configs[selected]||{})}),[configs,selected]);

  useEffect(()=>{
    let active=true;
    (async()=>{
      const {data:user}=await supabase.auth.getUser();
      if(!user?.user){window.location.href="/login";return;}
      const {data:admin,error:authError}=await supabase.rpc("is_current_user_admin");
      if(authError||admin!==true){window.location.href="/dashboard";return;}
      const {data,error:loadError}=await supabase.rpc("admin_get_dz_page_layout_draft");
      if(!active)return;
      if(loadError){setError(loadError.message);}
      else if(data){setConfigs(data.pages||{});setMenu(Array.isArray(data.menu)&&data.menu.length?data.menu:baseMenu);}
      setLoading(false);
    })();
    return()=>{active=false;};
  },[]);

  function change(key,value){setConfigs(old=>({...old,[selected]:{...defaults,...(old[selected]||{}),[key]:value}}));}
  function changeMenu(href,key,value){setMenu(old=>old.map(item=>item.href===href?{...item,[key]:value}:item));}
  async function save(){
    setBusy(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("admin_save_dz_page_layout_draft",{p_pages:configs,p_menu:menu});
    setBusy(false);if(e){setError(e.message);return;}setMessage("تم حفظ تعديلات الصفحات والقائمة كمسودة.");
  }
  async function publish(){
    if(!window.confirm("سيتم اعتماد إعدادات الصفحات والقائمة للزوار. هل تريد المتابعة؟"))return;
    setBusy(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("admin_publish_dz_page_layout");
    setBusy(false);if(e){setError(e.message);return;}setMessage("تم نشر إعدادات الصفحات والقائمة.");
  }
  async function restore(){
    if(!window.confirm("استعادة إعدادات الصفحات والقائمة السابقة؟"))return;
    setBusy(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("admin_restore_previous_dz_page_layout");
    if(e){setBusy(false);setError(e.message);return;}
    const {data}=await supabase.rpc("admin_get_dz_page_layout_draft");
    setConfigs(data?.pages||{});setMenu(data?.menu||baseMenu);setBusy(false);setMessage("تمت استعادة الإعدادات السابقة.");
  }

  return <main className="container" style={{maxWidth:1000,paddingTop:28,paddingBottom:60}}>
    <header className="site-header" style={{display:"flex",justifyContent:"space-between"}}><h1>محرر الصفحات والقائمة</h1><Link className="btn btn-outline" href="/admin/design">استوديو التصميم</Link></header>
    {loading?<p>جارٍ التحميل...</p>:<>
      {error?<p role="alert" style={{color:"#ff9e91"}}>{error}</p>:null}
      {message?<p role="status" style={{color:"var(--green)"}}>{message}</p>:null}
      <section className="card" style={{marginTop:18}}>
        <h2>اختر الصفحة المراد تعديلها</h2>
        <select value={selected} onChange={e=>setSelected(e.target.value)} style={{width:"100%",padding:12,marginTop:12,background:"var(--surface)",color:"var(--text)",border:"1px solid var(--border)",borderRadius:10}}>
          {pages.map(([href,label])=><option key={href} value={href}>{label} — {href}</option>)}
        </select>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12,marginTop:18}}>
          <label>اسم الصفحة في القائمة<input value={config.label} onChange={e=>change("label",e.target.value)} placeholder={pages.find(x=>x[0]===selected)?.[1]||""} style={inputStyle}/></label>
          <label>عنوان الصفحة<input value={config.pageTitle||""} onChange={e=>change("pageTitle",e.target.value)} placeholder="العنوان الظاهر في الصفحة" style={inputStyle}/></label>
          <label>وصف الصفحة<textarea value={config.pageDescription||""} onChange={e=>change("pageDescription",e.target.value)} placeholder="وصف أو مقدمة الصفحة" style={inputStyle}/></label>
          <label>عرض المحتوى<input type="number" min="320" max="1600" value={config.contentWidth||"1180"} onChange={e=>change("contentWidth",e.target.value)} style={inputStyle}/></label>
          <label>استدارة البطاقات<input type="number" min="0" max="40" value={config.radius||"16"} onChange={e=>change("radius",e.target.value)} style={inputStyle}/></label>
          {["bg","surface","green","gold"].map(k=><label key={k}>{({bg:"خلفية الصفحة",surface:"لون البطاقات",green:"اللون الأخضر",gold:"اللون الذهبي"})[k]}<div><input type="color" value={config[k]||({bg:"#070c0a",surface:"#101a15",green:"#16c784",gold:"#e0bd68"})[k]} onChange={e=>change(k,e.target.value)}/><button className="btn btn-outline" type="button" onClick={()=>change(k,"")} style={{marginInlineStart:8}}>افتراضي</button></div></label>)}
        </div>
        <p style={{color:"var(--muted)",marginTop:14}}>هذه الألوان تخص الصفحة المحددة فقط، وتترك بقية الصفحات على إعداداتها.</p>
      </section>
      <section className="card" style={{marginTop:18}}>
        <h2>إدارة عناصر قائمة ☰</h2><p style={{color:"var(--muted)"}}>غيّر الاسم، أظهر أو أخفِ العنصر، وحدد ترتيبه. الروابط الأصلية ووظائف الحساب تبقى محفوظة.</p>
        <div style={{display:"grid",gap:10,marginTop:14}}>
          {menu.map((item,i)=><div key={item.href} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(90px,1fr))",gap:8,alignItems:"center",padding:10,border:"1px solid var(--border)",borderRadius:10}}>
            <strong>{pages.find(p=>p[0]===item.href)?.[1]||item.href}</strong>
            <input value={item.label||""} onChange={e=>changeMenu(item.href,"label",e.target.value)} aria-label={"اسم "+item.href} style={inputStyle}/>
            <select value={item.icon||iconDefaults[item.href]||"🔹"} onChange={e=>changeMenu(item.href,"icon",e.target.value)} aria-label={"أيقونة "+item.href} style={inputStyle}>{iconOptions.map(icon=><option key={icon} value={icon}>{icon}</option>)}</select>
            <input type="number" min="1" max="30" value={item.order??i+1} onChange={e=>changeMenu(item.href,"order",Number(e.target.value))} aria-label="الترتيب" style={inputStyle}/>
            <label style={{whiteSpace:"nowrap"}}><input type="checkbox" checked={item.visible!==false} onChange={e=>changeMenu(item.href,"visible",e.target.checked)}/> ظاهر</label>
          </div>)}
        </div>
      </section>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:18}}>
        <button className="btn btn-outline" disabled={busy} onClick={save}>حفظ كمسودة</button>
        <button className="btn" disabled={busy} onClick={publish}>اعتماد ونشر</button>
        <button className="btn btn-outline" disabled={busy} onClick={restore}>استعادة السابق</button>
      </div>
    </>}
  </main>;
}
const inputStyle={width:"100%",padding:10,marginTop:6,background:"var(--bg)",color:"var(--text)",border:"1px solid var(--border)",borderRadius:9};
