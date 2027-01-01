"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

const blank = { id:null,title:"",description:"",reward_points:"100",action_url:"",is_active:true,assign_to_new_users:false,expires_at:"",proof_type:"text",required_for_withdrawal:false,icon:"🎯" };

export default function AdminTasksPage(){
 const [tasks,setTasks]=useState([]),[users,setUsers]=useState([]),[submissions,setSubmissions]=useState([]);
 const [form,setForm]=useState(blank),[target,setTarget]=useState("all"),[selected,setSelected]=useState([]);
 const [search,setSearch]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const [proofUrls,setProofUrls]=useState({});
 const [iconFile,setIconFile]=useState(null),[iconPreview,setIconPreview]=useState("");
 const [access,setAccess]=useState({manage:false,viewUsers:false,review:false,owner:false});
 const filtered=useMemo(()=>users.filter(u=>[u.email,u.full_name,u.username].some(v=>String(v||"").toLowerCase().includes(search.toLowerCase().trim()))),[users,search]);
 async function refresh(currentAccess=access){
  const requests=await Promise.all([
   currentAccess.manage?supabase.rpc("admin_list_tasks"):Promise.resolve({data:[],error:null}),
   currentAccess.viewUsers?supabase.rpc("admin_list_users"):Promise.resolve({data:[],error:null}),
   currentAccess.review?supabase.rpc("admin_list_task_submissions"):Promise.resolve({data:[],error:null})
  ]);
  const [a,b,c]=requests;
  if(a.error||b.error||c.error){setError("تعذر تحميل بعض بيانات المهام وفق الصلاحيات الممنوحة.");}
  setTasks(a.data||[]);setUsers(b.data||[]);setSubmissions(c.data||[]);
  const imageRows=(c.data||[]).filter(row=>row.proof_image_path);
  const signed=await Promise.all(imageRows.map(async row=>{const {data}=await supabase.storage.from("dz-task-proofs").createSignedUrl(row.proof_image_path,3600);return [row.assignment_id,data?.signedUrl||""];}));
  setProofUrls(Object.fromEntries(signed));setLoading(false);
 }
 useEffect(()=>{(async()=>{
  const {data:auth}=await supabase.auth.getUser();if(!auth?.user){window.location.href="/login";return;}
  const owner=auth.user.id==="759cc57e-4808-4513-9bbe-7d3772cd03a3";
  const keys=["manage_tasks","view_users","review_tasks"];
  const checks=await Promise.all(keys.map(p=>supabase.rpc("dz_has_admin_permission",{p_permission:p})));
  const next={manage:owner||checks[0].data===true,viewUsers:owner||checks[1].data===true,review:owner||checks[2].data===true,owner};
  if(!next.manage&&!next.review){window.location.href="/admin";return;}
  setAccess(next);await refresh(next);
 })();},[]);
 function edit(task){setForm({...task,reward_points:String(task.reward_points),expires_at:task.expires_at?new Date(task.expires_at).toISOString().slice(0,16):"",proof_type:task.proof_type||"text",required_for_withdrawal:task.required_for_withdrawal===true,icon:task.icon||""});setIconFile(null);setIconPreview(task.icon||"");window.scrollTo({top:0,behavior:"smooth"});}
 async function save(e){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  let iconUrl=form.icon||"🎯";
  if(iconFile){
   const extension=iconFile.type==="image/png"?"png":iconFile.type==="image/webp"?"webp":"jpg";
   const path=(form.id||crypto.randomUUID())+"/"+Date.now()+"."+extension;
   const {error:uploadError}=await supabase.storage.from("dz-task-icons").upload(path,iconFile,{cacheControl:"31536000",contentType:iconFile.type,upsert:false});
   if(uploadError){setSaving(false);setError("تعذر رفع أيقونة المهمة: "+uploadError.message);return;}
   const {data:publicData}=supabase.storage.from("dz-task-icons").getPublicUrl(path);
   iconUrl=publicData?.publicUrl||"";
   if(!iconUrl){setSaving(false);setError("تعذر إنشاء رابط صورة الأيقونة.");return;}
  }
  const {data,error}=await supabase.rpc("admin_save_task",{p_task_id:form.id,p_title:form.title,p_description:form.description,p_reward_points:Number(form.reward_points),p_action_url:form.action_url||null,p_is_active:form.is_active,p_assign_to_new_users:form.assign_to_new_users,p_expires_at:form.expires_at?new Date(form.expires_at).toISOString():null,p_proof_type:form.proof_type,p_required_for_withdrawal:access.owner?form.required_for_withdrawal:false,p_icon:iconUrl});
  setSaving(false);if(error){setError(error.message);return;}setNotice("تم حفظ المهمة بنجاح.");setForm(blank);setIconFile(null);setIconPreview("");await refresh();
 }
 async function assign(task){
  setError("");setNotice("");
  if(target==="selected"&&!selected.length){setError("اختر مستخدماً واحداً على الأقل.");return;}
  const count=target==="all"?users.length:selected.length;
  if(!window.confirm("إسناد المهمة إلى "+count+" مستخدم؟ لن تُكرر الإسنادات السابقة."))return;
  const {data,error}=await supabase.rpc("admin_assign_task",{p_task_id:task.id,p_target:target,p_user_ids:target==="selected"?selected:null});
  if(error){setError(error.message);return;}setNotice("تم إسناد المهمة إلى "+data+" مستخدم جديد.");setSelected([]);await refresh();
 }
 async function review(row,decision){
  const note=window.prompt(decision==="approved"?"ملاحظة للأرشيف (اختياري):":"سبب الرفض (اختياري):")||"";
  if(!window.confirm(decision==="approved"?"تأكيد قبول الإنجاز وإضافة "+row.reward_points+" نقطة؟":"تأكيد رفض الإنجاز؟"))return;
  const {error}=await supabase.rpc("admin_review_task_submission",{p_assignment_id:row.assignment_id,p_decision:decision,p_admin_note:note});
  if(error){setError(error.message);return;}setNotice(decision==="approved"?"تم اعتماد المهمة وإضافة المكافأة.":"تم رفض الإنجاز.");await refresh();
 }
 async function remove(task){if(!window.confirm("أرشفة المهمة وإيقاف إسنادها؟ ستبقى سجلات الإنجاز والمكافآت محفوظة."))return;const {error}=await supabase.rpc("admin_delete_task",{p_task_id:task.id});if(error){setError(error.message);return;}setNotice("تمت أرشفة المهمة وإيقاف إسنادها.");await refresh();}
 return <main className="container" style={{maxWidth:1100,paddingTop:28,minHeight:"70vh"}}>
  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></div>
  <section className="admin-hero"><p className="admin-kicker">DZ REWARDS / TASK CONTROL</p><h1>إدارة المهام والتوزيع</h1><p>أنشئ قوالب للأعضاء الجدد أو أرسل المهام إلى الأعضاء الحاليين.</p></section>
  {error?<p role="alert" style={{color:"#f99"}}>{error}</p>:null}{notice?<p role="status" style={{color:"#36d889"}}>{notice}</p>:null}
  {access.manage ? <section className="card" style={{marginTop:18}}>
   <h2>{form.id?"تعديل المهمة":"إنشاء مهمة جديدة"}</h2>
   <form onSubmit={save} style={{display:"grid",gap:12}}>
    <label>عنوان المهمة<input required minLength={3} maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
    <label>ملف أيقونة المهمة
     <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&(file.size>2*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))){setError("اختر PNG أو JPG أو WEBP بحجم لا يتجاوز 2 ميغابايت.");e.target.value="";return;}setError("");setIconFile(file);setIconPreview(file?URL.createObjectURL(file):"");}}/>
     <small style={{display:"block",marginTop:5}}>PNG / JPG / WEBP — حتى 2 ميغابايت. اتركه فارغاً للاحتفاظ بالأيقونة الحالية.</small>
     {iconPreview?<img src={iconPreview} alt="معاينة أيقونة المهمة" style={{width:58,height:58,objectFit:"contain",marginTop:8,borderRadius:10}}/>:null}
    </label>
    <label>وصف المهمة<textarea rows={3} maxLength={1000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
     <label>المكافأة بالنقاط<input type="number" min="0" max="1000000" value={form.reward_points} onChange={e=>setForm({...form,reward_points:e.target.value})} required/></label>
     <label>رابط تنفيذ المهمة<input type="url" maxLength={1000} value={form.action_url} onChange={e=>setForm({...form,action_url:e.target.value})} placeholder="https://..."/></label>
     <label>تاريخ انتهاء المهمة<input type="datetime-local" value={form.expires_at} onChange={e=>setForm({...form,expires_at:e.target.value})}/></label><label>طريقة تأكيد الإنجاز<select value={form.proof_type} onChange={e=>setForm({...form,proof_type:e.target.value})}><option value="text">نص أو رابط</option><option value="image">صورة إثبات</option></select></label>
    </div>
    {access.owner ? <label className="card" style={{padding:12,border:"1px solid var(--gold)"}}><input type="checkbox" checked={form.required_for_withdrawal} onChange={e=>setForm({...form,required_for_withdrawal:e.target.checked})}/> مهمة إجبارية لإتاحة السحب بعد اعتماد إنجازها</label> : null}
    <label><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form,is_active:e.target.checked})}/> المهمة مفعّلة</label>
    <label><input type="checkbox" checked={form.assign_to_new_users} onChange={e=>setForm({...form,assign_to_new_users:e.target.checked})}/> إسناد تلقائي لكل مستخدم جديد يسجل لاحقاً</label>
    <div style={{display:"flex",gap:10,flexWrap:"wrap"}}><button className="btn" disabled={saving}>{saving?"جارٍ الحفظ...":"حفظ المهمة"}</button><button type="button" className="btn btn-outline" onClick={()=>setForm(blank)}>مهمة جديدة</button></div>
   </form>
  </section> : null}
  {access.manage ? <section className="card" style={{marginTop:18}}>
   <h2>إسناد مهمة إلى الأعضاء الحاليين</h2><p>يمكنك اختيار جميع الأعضاء أو مجموعة محددة. الإسنادات المكررة لا تُنشأ.</p>
   <div style={{display:"flex",gap:16,flexWrap:"wrap"}}><label><input type="radio" checked={target==="all"} onChange={()=>setTarget("all")}/> جميع الأعضاء ({users.length})</label><label><input type="radio" checked={target==="selected"} onChange={()=>setTarget("selected")}/> أعضاء محددون ({selected.length})</label></div>
   {target==="selected"&&access.viewUsers?<div style={{marginTop:12}}><input style={{width:"100%"}} placeholder="بحث بالاسم أو البريد" value={search} onChange={e=>setSearch(e.target.value)}/><div style={{maxHeight:220,overflow:"auto",display:"grid",gap:6,marginTop:8}}>{filtered.map(u=><label key={u.user_id}><input type="checkbox" checked={selected.includes(u.user_id)} onChange={e=>setSelected(old=>e.target.checked?[...old,u.user_id]:old.filter(x=>x!==u.user_id))}/> {u.full_name||u.username||"عضو"} — {u.email}</label>)}</div></div>:target==="selected"?<p>تحتاج صلاحية عرض المستخدمين لاختيار أعضاء محددين.</p>:null}
  </section> : null}
  {access.manage ? <section style={{marginTop:22}}><h2>المهام المنشأة ({tasks.length})</h2>{loading?<p>جارٍ التحميل...</p>:tasks.map(t=><article className="card" key={t.id} style={{marginTop:10,display:"grid",gap:8}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><strong><span aria-hidden="true" style={{display:"inline-flex",width:30,height:30,verticalAlign:"middle",marginInlineEnd:8}}>{t.icon?.startsWith("http")?<img src={t.icon} alt="" style={{width:"100%",height:"100%",objectFit:"contain"}}/>:t.icon||"🎯"}</span>{t.title}</strong><p>{t.description}</p><small>طريقة الإثبات: {t.proof_type==="image"?"صورة":"نص أو رابط"} · المكافأة: {t.reward_points} نقطة · مسندة: {t.assigned_count} · قيد المراجعة: {t.submitted_count} · مكتملة: {t.approved_count}</small><p><small>{t.is_active?"مفعّلة":"متوقفة"} · {t.assign_to_new_users?"تُسند تلقائياً للجدد":"ليست تلقائية"} · {t.required_for_withdrawal?"إجبارية للسحب":"اختيارية للسحب"}</small></p></div><div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"start"}}><button className="btn btn-outline" type="button" onClick={()=>edit(t)}>تعديل</button><button className="btn" type="button" onClick={()=>assign(t)}>إسناد الآن</button><button className="btn btn-outline" type="button" onClick={()=>remove(t)}>أرشفة</button></div></div></article>)}</section> : null}
  {access.review ? <section id="task-submissions" style={{marginTop:26,scrollMarginTop:24}}><h2>إنجازات بانتظار المراجعة ({submissions.length})</h2>{submissions.length===0?<p>لا توجد طلبات مراجعة حالياً.</p>:submissions.map(s=><article className="card" key={s.assignment_id} style={{marginTop:10}}><strong>{s.title}</strong><p>{s.full_name||s.username||s.email} · {s.reward_points} نقطة</p><p>{s.proof_type==="image"?"إثبات بصورة":(s.proof||"لم يرفق المستخدم تفاصيل إضافية.")}</p>{s.proof_image_path?(proofUrls[s.assignment_id]?<a href={proofUrls[s.assignment_id]} target="_blank" rel="noopener noreferrer"><img src={proofUrls[s.assignment_id]} alt="صورة إثبات المهمة" style={{display:"block",maxWidth:"min(100%,420px)",maxHeight:360,objectFit:"contain",borderRadius:12,border:"1px solid var(--border)"}}/></a>:<small>جارٍ تجهيز صورة الإثبات...</small>):null}<small>{s.email}</small>{access.owner ? <div style={{display:"flex",gap:8,marginTop:12}}><button className="btn" onClick={()=>review(s,"approved")}>قبول وإضافة النقاط</button><button className="btn btn-outline" onClick={()=>review(s,"rejected")}>رفض الإنجاز</button></div> : <p>يمكنك عرض الإثباتات فقط؛ القبول أو الرفض وإضافة النقاط من صلاحيات المالك فقط.</p>}</article>)}</section> : null}
 </main>;
}
