"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function TasksPage(){
 const {t}=useLocale();
 const [tasks,setTasks]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[proofs,setProofs]=useState({}),[busy,setBusy]=useState("");
 async function load(){
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){window.location.href="/login";return;}
  const {data,error}=await supabase.rpc("user_list_my_tasks");
  if(error){setError("تعذر تحميل المهام. قد يحتاج النظام إلى تحديث قاعدة البيانات.");}
  else setTasks(data||[]);
  setLoading(false);
 }
 useEffect(()=>{load();},[]);
 async function submit(task){
  const proofType=task.proof_type||"text";
  const file=proofFiles[task.assignment_id];
  const proof=String(proofs[task.assignment_id]||"").trim();
  if(proofType==="text"&&!proof){setError("اكتب نص الإثبات أو الرابط أولاً.");return;}
  if(proofType==="image"&&!file){setError("اختر صورة الإثبات أولاً.");return;}
  if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)){setError("الصورة يجب أن تكون JPG أو PNG أو WEBP وألا يتجاوز حجمها 5 ميغابايت.");return;}
  if(!window.confirm("إرسال الإثبات إلى الإدارة للمراجعة؟ لن تُضاف النقاط إلا بعد قبول الإنجاز."))return;
  setBusy(task.assignment_id);setError("");
  let imagePath=null;
  if(proofType==="image"){
   const {data:{user}}=await supabase.auth.getUser();
   if(!user){setBusy("");setError("انتهت جلسة الدخول. سجّل الدخول مجدداً.");return;}
   const safeName=String(file.name||"proof").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80);
   imagePath=user.id+"/"+task.assignment_id+"/"+Date.now()+"-"+safeName;
   const {error:uploadError}=await supabase.storage.from("dz-task-proofs").upload(imagePath,file,{contentType:file.type,upsert:false});
   if(uploadError){setBusy("");setError("تعذر رفع صورة الإثبات: "+uploadError.message);return;}
  }
  const {error}=await supabase.rpc("user_submit_task",{p_assignment_id:task.assignment_id,p_proof:proofType==="text"?proof:null,p_proof_image_path:imagePath});
  if(error){
   if(imagePath) await supabase.storage.from("dz-task-proofs").remove([imagePath]);
   setBusy("");setError(error.message);return;
  }
  setBusy("");setProofs(old=>({...old,[task.assignment_id]:""}));setProofFiles(old=>({...old,[task.assignment_id]:null}));await load();
 }
 const status={assigned:"متاحة",submitted:"قيد المراجعة",approved:"مكتملة",rejected:"تحتاج إعادة الإرسال"};
 return <main className="container dz-tasks-page">
  <section className="dz-tasks-hero"><div className="dz-tasks-hero-icon">☑</div><div><span className="dz-tasks-kicker">DZ REWARDS · TASK CENTER</span><h1>{t("المهام اليومية")}</h1><p>أنجز المهام المسندة إليك وأرسلها للمراجعة لتحصل على نقاطك.</p></div></section>
  <div className="dz-tasks-tabs" aria-label="حالات المهام"><span className="is-active">مهامي</span><Link href="/offers">العروض</Link></div>
  {error?<p role="alert" style={{color:"#f99"}}>{error}</p>:null}
  {loading?<section className="dz-tasks-notice">جارٍ تحميل مهامك...</section>:tasks.length===0?<section className="dz-tasks-notice"><span className="dz-tasks-notice-icon">ⓘ</span><div><strong>لا توجد مهام مسندة إليك حالياً</strong><p>ستظهر هنا المهام التي تضيفها الإدارة أو تُسند تلقائياً عند التسجيل.</p></div></section>:<section className="dz-task-list">{tasks.map(task=><article className="dz-task-card" key={task.assignment_id}>
   <div className="dz-task-icon" aria-hidden="true">{task.status==="approved"?"✓":"☑"}</div><div className="dz-task-copy"><span className="dz-task-tag">{status[task.status]||task.status}</span><h2>{task.title}</h2><p>{task.description}</p>{task.expires_at?<small>ينتهي: {new Date(task.expires_at).toLocaleString("ar-DZ")}</small>:null}{task.admin_note?<small style={{display:"block"}}>ملاحظة الإدارة: {task.admin_note}</small>:null}
   {task.action_url&&task.status!=="approved"?<p><a className="btn btn-outline" href={task.action_url} target="_blank" rel="noopener noreferrer">تنفيذ المهمة</a></p>:null}
   {task.status==="assigned"||task.status==="rejected"?<div style={{marginTop:10}}>{task.proof_type==="image"?<label style={{display:"grid",gap:8}}>أرفق صورة الإثبات (JPG / PNG / WEBP، حتى 5 ميغابايت)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProofFiles(old=>({...old,[task.assignment_id]:e.target.files?.[0]||null}))}/>{proofFiles[task.assignment_id]?<small>{proofFiles[task.assignment_id].name}</small>:null}</label>:<label style={{display:"grid",gap:8}}>اكتب نص الإثبات أو الرابط<textarea rows={2} maxLength={1000} required value={proofs[task.assignment_id]||""} onChange={e=>setProofs(old=>({...old,[task.assignment_id]:e.target.value}))} placeholder="اكتب تفاصيل الإنجاز أو رابط الإثبات..." style={{width:"100%"}}/></label>}<button className="btn" disabled={busy===task.assignment_id} onClick={()=>submit(task)}>{busy===task.assignment_id?"جارٍ الإرسال...":"إرسال الإنجاز للمراجعة"}</button></div>:null}
  </div><div className="dz-task-side"><strong>+{Number(task.reward_points).toLocaleString("en-US")} <small>نقطة</small></strong><span className="dz-task-disabled">{status[task.status]}</span></div>
  </article>)}</section>}
  <section className="dz-tasks-footer"><h2>هل تريد جمع نقاط الآن؟</h2><p>استكشف العروض المتاحة وشارك فيها وفق شروط كل عرض.</p><Link href="/offers" className="btn">استكشاف العروض</Link></section>
 </main>;
}
