"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const fields = [
  ["birth_date","تاريخ الميلاد"],
  ["wilaya","ولاية الإقامة"],
  ["phone","رقم الهاتف"],
];
const defaults = {
  birth_date:{visible:true,required:false},
  wilaya:{visible:true,required:false},
  phone:{visible:true,required:false},
};
export default function RegistrationSettingsPage(){
 const [settings,setSettings]=useState(defaults),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 useEffect(()=>{(async()=>{
  const {data:u}=await supabase.auth.getUser();
  if(!u?.user){location.href="/login";return;}
  const {data:a,error:ae}=await supabase.rpc("is_current_user_admin");
  if(ae||a!==true){location.href="/dashboard";return;}
  const {data,e}=await supabase.rpc("admin_get_dz_registration_settings");
  if(e)setError(e.message); else if(data)setSettings({...defaults,...data});
  setLoading(false);
 })();},[]);
 function change(key,prop,value){setSettings(old=>({...old,[key]:{...old[key],[prop]:value}}));}
 async function save(){setBusy(true);setError("");setMessage("");const {error:e}=await supabase.rpc("admin_save_dz_registration_settings",{p_settings:settings});setBusy(false);if(e)setError(e.message);else setMessage("تم حفظ إعدادات التسجيل كمسودة.");}
 async function publish(){if(!confirm("سيتم تطبيق هذه الإعدادات على نموذج التسجيل للزوار. متابعة؟"))return;setBusy(true);setError("");setMessage("");const {error:e}=await supabase.rpc("admin_publish_dz_registration_settings");setBusy(false);if(e)setError(e.message);else setMessage("تم اعتماد إعدادات التسجيل.");}
 return <main className="container" style={{maxWidth:850,paddingTop:28,paddingBottom:60}}>
 <header style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><h1>إعدادات إنشاء الحساب</h1><Link className="btn btn-outline" href="/admin">لوحة الإدارة</Link></header>
 <p style={{color:"var(--muted)"}}>تحكم في ظهور الحقول وما إذا كان إدخالها إجبارياً عند إنشاء حساب جديد.</p>
 {loading?<p>جارٍ التحميل...</p>:<>
 {fields.map(([key,label])=><section className="card" key={key} style={{marginTop:14,display:"flex",justifyContent:"space-between",gap:14,alignItems:"center",flexWrap:"wrap"}}>
 <strong>{label}</strong><div style={{display:"flex",gap:18,flexWrap:"wrap"}}>
 <label><input type="checkbox" checked={settings[key]?.visible!==false} onChange={e=>change(key,"visible",e.target.checked)}/> إظهار الحقل</label>
 <label style={{opacity:settings[key]?.visible === false ? 0.5 : 1}}><input type="checkbox" disabled={settings[key]?.visible===false} checked={settings[key]?.required===true} onChange={e=>change(key,"required",e.target.checked)}/> إجبار المستخدم على تعبئته</label>
 </div></section>)}
 <p style={{color:"var(--muted)",marginTop:14}}>إخفاء الحقل يعطّل إلزاميته تلقائياً. لا تؤثر هذه الخيارات في الحسابات الموجودة.</p>
 <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:18}}><button className="btn btn-outline" disabled={busy} onClick={save}>حفظ كمسودة</button><button className="btn" disabled={busy} onClick={publish}>اعتماد الإعدادات</button></div>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert" style={{color:"#ff9e91"}}>{error}</p>}
 </>}
 </main>;
}
