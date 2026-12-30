"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function TasksPage(){
 const {t}=useLocale();
 const [tasks,setTasks]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[proofs,setProofs]=useState({}),[proofFiles,setProofFiles]=useState({}),[busy,setBusy]=useState("");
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
 return <main className="container offers-page dz-tasks-page">
  <section className="offers-content dz-tasks-content">
   <div className="offers-section-head dz-tasks-section-head">
    <div><h2>المهام المتاحة</h2><p>أنجز المهام واجمع النقاط بعد مراجعة الإثبات.</p></div>
    <span className="offers-live"><i /> {tasks.length.toLocaleString("en-US")} مهمة</span>
   </div>
   {error?<p role="alert" className="dz-task-error">{error}</p>:null}
   {loading?<div className="offers-state"><div className="offers-loader" /><strong>جارٍ تحميل مهامك...</strong></div>:
    tasks.length===0?<div className="offers-state"><div className="offers-empty-icon">✧</div><strong>لا توجد مهام مسندة إليك حالياً</strong><p>ستظهر هنا المهام التي تضيفها الإدارة أو تُسند تلقائياً عند التسجيل.</p></div>:
    <section className="offers-grid dz-task-grid">{tasks.map(task=><article className="offer-card dz-task-offer-card" key={task.assignment_id}>
     <div className="offer-card-top dz-task-card-top">
      <span className="offer-icon dz-task-card-icon" aria-hidden="true">{task.status==="approved"?"✓":"☑"}</span>
      <span className="offer-available"><i /> {status[task.status]||task.status}</span>
     </div>
     <div className="offer-card-copy dz-task-card-copy">
      <h3>{task.title}</h3>
      {/* Task description hidden by design: keep only the task title and reward prominent. */}
      {task.expires_at?<small className="dz-task-meta">ينتهي: {new Date(task.expires_at).toLocaleString("ar-DZ")}</small>:null}
      {task.admin_note?<small className="dz-task-meta dz-task-admin-note">ملاحظة الإدارة: {task.admin_note}</small>:null}
     </div>
     {task.action_url&&task.status!=="approved"?<a className="offer-start dz-task-action-link" href={task.action_url} target="_blank" rel="noopener noreferrer">تنفيذ المهمة <span>↗</span></a>:null}
     {task.status==="assigned"||task.status==="rejected"?<div className="dz-task-proof">
      {task.proof_type==="image"?<label className="dz-task-proof-label">أرفق صورة الإثبات <small>JPG / PNG / WEBP — حتى 5 ميغابايت</small>
       <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProofFiles(old=>({...old,[task.assignment_id]:e.target.files?.[0]||null}))}/>
       {proofFiles[task.assignment_id]?<small className="dz-task-file-name">{proofFiles[task.assignment_id].name}</small>:null}
      </label>:<label className="dz-task-proof-label">نص الإثبات أو الرابط
       <textarea rows={2} maxLength={1000} required value={proofs[task.assignment_id]||""} onChange={e=>setProofs(old=>({...old,[task.assignment_id]:e.target.value}))} placeholder="اكتب تفاصيل الإنجاز أو رابط الإثبات..." />
      </label>}
      <button className="offer-start dz-task-submit" disabled={busy===task.assignment_id} onClick={()=>submit(task)}>{busy===task.assignment_id?"جارٍ الإرسال...":"إرسال الإنجاز للمراجعة"} <span>✓</span></button>
     </div>:null}
     <div className="offer-card-bottom dz-task-card-bottom">
      <div className="offer-reward"><strong>+{Number(task.reward_points).toLocaleString("en-US")}</strong><span>نقطة</span></div>
      <span className={"dz-task-status-pill "+(task.status==="approved"?"is-complete":task.status==="submitted"?"is-pending":"")}>{status[task.status]||task.status}</span>
     </div>
    </article>)}</section>}
  </section>
 </main>;
}
