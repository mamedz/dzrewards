"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useLocale } from "../../components/LocaleProvider";

export default function TasksPage(){
 const {t}=useLocale();
 const [tasks,setTasks]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[proofs,setProofs]=useState({}),[proofFiles,setProofFiles]=useState({}),[busy,setBusy]=useState(""),[selectedTask,setSelectedTask]=useState(null);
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
      <span className="offer-icon dz-task-card-icon" aria-hidden="true">{task.icon?.startsWith("http")?<img src={task.icon} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/>:task.icon||"🎯"}</span>
      <span className="offer-available"><i /> {status[task.status]||task.status}</span>
     </div>
     <div className="offer-card-copy dz-task-card-copy">
      <h3>{task.title}</h3>
      {/* Task description hidden by design: keep only the task title and reward prominent. */}
      {task.expires_at?<small className="dz-task-meta">ينتهي: {new Date(task.expires_at).toLocaleString("ar-DZ")}</small>:null}
      {task.admin_note?<small className="dz-task-meta dz-task-admin-note">ملاحظة الإدارة: {task.admin_note}</small>:null}
     </div>
     <button className="offer-start dz-task-details-button" type="button" onClick={()=>setSelectedTask(task)}>عرض التفاصيل <span>＋</span></button>
     <div className="offer-card-bottom dz-task-card-bottom">
      <div className="offer-reward"><strong>+{Number(task.reward_points).toLocaleString("en-US")}</strong><span>نقطة</span></div>
      <span className={"dz-task-status-pill "+(task.status==="approved"?"is-complete":task.status==="submitted"?"is-pending":"")}>{status[task.status]||task.status}</span>
     </div>
    </article>)}</section>}
  </section>
  {selectedTask?<div className="offer-modal-backdrop dz-task-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setSelectedTask(null);}}>
   <section className="offer-modal dz-task-modal" role="dialog" aria-modal="true" aria-labelledby="dz-task-modal-title">
    <button className="offer-modal-close" type="button" onClick={()=>setSelectedTask(null)} aria-label="إغلاق">×</button>
    <div className="offer-modal-brand"><span className="offer-icon dz-task-modal-icon" aria-hidden="true">{selectedTask.icon?.startsWith("http")?<img src={selectedTask.icon} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/>:selectedTask.icon||"🎯"}</span><span className="offers-live"><i /> {status[selectedTask.status]||selectedTask.status}</span></div>
    <h2 id="dz-task-modal-title">{selectedTask.title}</h2>
    <div className="offer-modal-reward"><span>مكافأة المهمة</span><strong>+{Number(selectedTask.reward_points).toLocaleString("en-US")} نقطة</strong></div>
    <div className="offer-modal-section">
     <h3>تفاصيل المهمة</h3>
     {selectedTask.description?<div className="offer-terms-copy" dir="auto">{selectedTask.description}</div>:<p>أكمل المطلوب في هذه المهمة واتبع التعليمات لإرسال إثبات الإنجاز.</p>}
     {selectedTask.admin_note?<div className="offer-terms-copy dz-task-modal-note" dir="auto">ملاحظة الإدارة: {selectedTask.admin_note}</div>:null}
     {selectedTask.expires_at?<p className="dz-task-meta">موعد الانتهاء: {new Date(selectedTask.expires_at).toLocaleString("ar-DZ")}</p>:null}
    </div>
    {selectedTask.action_url&&selectedTask.status!=="approved"?<a className="offer-modal-launch" href={selectedTask.action_url} target="_blank" rel="noopener noreferrer">تنفيذ المهمة لدى الشريك <span>↗</span></a>:null}
    {selectedTask.status==="assigned"||selectedTask.status==="rejected"?<div className="offer-terms-group dz-task-modal-proof">
     <h3>إرسال إثبات الإنجاز</h3>
     {selectedTask.proof_type==="image"?<label className="dz-task-proof-label">أرفق صورة الإثبات <small>JPG / PNG / WEBP — حتى 5 ميغابايت</small>
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProofFiles(prev=>({...prev,[selectedTask.assignment_id]:e.target.files?.[0]||null}))}/>
      {proofFiles[selectedTask.assignment_id]?<small className="dz-task-file-name">{proofFiles[selectedTask.assignment_id].name}</small>:null}
     </label>:<label className="dz-task-proof-label">نص الإثبات أو الرابط
      <textarea rows={3} maxLength={1000} value={proofs[selectedTask.assignment_id]||""} onChange={e=>setProofs(prev=>({...prev,[selectedTask.assignment_id]:e.target.value}))} placeholder="اكتب تفاصيل الإنجاز أو رابط الإثبات..."/>
     </label>}
     <button className="offer-modal-launch" type="button" disabled={busy===selectedTask.assignment_id} onClick={()=>submit(selectedTask)}>{busy===selectedTask.assignment_id?"جارٍ الإرسال...":"إرسال الإنجاز للمراجعة"} <span>✓</span></button>
    </div>:<p className="offer-modal-note">{status[selectedTask.status]||selectedTask.status}</p>}
   </section>
  </div>:null}
 </main>;
}
