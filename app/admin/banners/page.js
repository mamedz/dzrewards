"use client";

import { useEffect,useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { BrandLogo } from "../../../components/BrandProvider";

const empty={id:null,title:"",image_url:"",image_path:"",link_url:"",alt_text:"DZ Rewards",is_active:true,sort_order:0};
export default function AdminBannersPage(){
 const [rows,setRows]=useState([]),[form,setForm]=useState(empty),[file,setFile]=useState(null);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[previewUrl,setPreviewUrl]=useState("");
 async function load(){
  const {data:allowed,error:authError}=await supabase.rpc("dz_has_admin_permission",{p_permission:"manage_banners"});
  if(authError||allowed!==true){window.location.href="/admin";return;}
  const {data,error}=await supabase.rpc("admin_list_dz_banners");
  if(error)setError("تعذر تحميل البنرات. تأكد من تطبيق تحديث قاعدة البيانات.");
  else setRows(data||[]);
  setLoading(false);
 }
 useEffect(()=>{load();},[]);
 useEffect(()=>{if(!file){setPreviewUrl("");return;}const url=URL.createObjectURL(file);setPreviewUrl(url);return()=>URL.revokeObjectURL(url);},[file]);
 function edit(row){setForm({...row});setFile(null);window.scrollTo({top:0,behavior:"smooth"});}
 async function save(e){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  let imageUrl=form.image_url,imagePath=form.image_path;
  if(file){
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setError("الصيغ المسموحة JPG وPNG وWebP فقط.");setSaving(false);return;}
   if(file.size>5*1024*1024){setError("حجم الصورة يجب ألا يتجاوز 5 ميغابايت.");setSaving(false);return;}
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
   imagePath="banners/"+Date.now()+"-"+Math.random().toString(36).slice(2)+"."+ext;
   const {error:uploadError}=await supabase.storage.from("dz-banners").upload(imagePath,file,{contentType:file.type,upsert:false});
   if(uploadError){setError("تعذر رفع الصورة: "+uploadError.message);setSaving(false);return;}
   imageUrl=supabase.storage.from("dz-banners").getPublicUrl(imagePath).data.publicUrl;
  }
  const {error}=await supabase.rpc("admin_save_dz_banner",{
   p_id:form.id,p_title:form.title,p_image_url:imageUrl||null,p_image_path:imagePath||null,
   p_link_url:form.link_url||null,p_alt_text:form.alt_text,p_is_active:form.is_active,p_sort_order:Number(form.sort_order)
  });
  setSaving(false);
  if(error){if(file&&imagePath)await supabase.storage.from("dz-banners").remove([imagePath]);setError(error.message);return;}
  setNotice("تم حفظ البنر بنجاح.");setForm(empty);setFile(null);await load();
 }
 async function archive(row){
  if(!window.confirm("إيقاف عرض هذا البنر؟ سيبقى محفوظاً ويمكن تفعيله لاحقاً."))return;
  const {error}=await supabase.rpc("admin_archive_dz_banner",{p_id:row.id});
  if(error){setError(error.message);return;}setNotice("تم إيقاف البنر.");await load();
 }
 async function toggle(row){
  const {error}=await supabase.rpc("admin_save_dz_banner",{p_id:row.id,p_title:row.title,p_image_url:row.image_url,p_image_path:row.image_path,p_link_url:row.link_url,p_alt_text:row.alt_text,p_is_active:!row.is_active,p_sort_order:row.sort_order});
  if(error){setError(error.message);return;}setNotice(row.is_active?"تم إيقاف البنر.":"تم تفعيل البنر.");await load();
 }
 return <main className="container" style={{maxWidth:1050,paddingTop:28,minHeight:"70vh"}}>
  <header className="site-header"><Link href="/" className="logo"><BrandLogo className="global-brand-logo" alt="DZ Rewards" /></Link><Link href="/admin" className="btn btn-outline">لوحة الإدارة</Link></header>
  <section className="admin-hero"><p className="admin-kicker">DZ REWARDS / BANNER STUDIO</p><h1>إدارة البنرات الإعلانية</h1><p>ارفع حتى أربعة بنرات، وحدد ترتيب ظهورها والرابط الذي يفتحه الزائر.</p></section>
  {error?<p role="alert" style={{color:"#f99"}}>{error}</p>:null}{notice?<p role="status" style={{color:"#36d889"}}>{notice}</p>:null}
  <section className="card" style={{marginTop:18}}>
   <h2>{form.id?"تعديل البنر":"إضافة بنر جديد"}</h2>
   <form onSubmit={save} style={{display:"grid",gap:13}}>
    <label>اسم البنر<input required minLength={2} maxLength={120} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="مثال: عروض الأسبوع"/></label>
    <label>صورة البنر (JPG / PNG / WebP، حتى 5MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
    {(file||form.image_url)?<div style={{border:"1px solid #294438",borderRadius:14,padding:8}}><img src={file?previewUrl:form.image_url} alt="معاينة البنر" style={{width:"100%",maxHeight:220,objectFit:"contain",borderRadius:10}}/></div>:null}
    <label>الرابط عند الضغط (اختياري)<input type="url" maxLength={2000} value={form.link_url||""} onChange={e=>setForm({...form,link_url:e.target.value})} placeholder="https://..."/></label>
    <label>النص البديل للصورة<input maxLength={160} value={form.alt_text||""} onChange={e=>setForm({...form,alt_text:e.target.value})}/></label>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}>
     <label>ترتيب الظهور<input type="number" min="0" max="1000" value={form.sort_order} onChange={e=>setForm({...form,sort_order:e.target.value})}/></label>
     <label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form,is_active:e.target.checked})}/> بنر مفعّل</label>
    </div>
    <div style={{display:"flex",gap:9,flexWrap:"wrap"}}><button className="btn" disabled={saving}>{saving?"جارٍ الحفظ والرفع...":"حفظ البنر"}</button><button type="button" className="btn btn-outline" onClick={()=>{setForm(empty);setFile(null);}}>إضافة جديد</button></div>
   </form>
  </section>
  <section style={{marginTop:24}}><h2>البنرات المحفوظة ({rows.length}/4 مفعّلة)</h2>{loading?<p>جارٍ التحميل...</p>:rows.length===0?<p>لم تضف أي بنر بعد.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:14}}>{rows.map(row=><article className="card" key={row.id} style={{display:"grid",gap:9}}><img src={row.image_url} alt={row.alt_text} style={{width:"100%",height:150,objectFit:"contain",background:"#07140e",borderRadius:12}}/><strong>{row.title}</strong><small>الترتيب: {row.sort_order} · {row.is_active?"مفعّل":"متوقف"}</small><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn btn-outline" onClick={()=>edit(row)}>تعديل</button><button className="btn" onClick={()=>toggle(row)}>{row.is_active?"إيقاف":"تفعيل"}</button><button className="btn btn-outline" onClick={()=>archive(row)}>أرشفة</button></div></article>)}</div>}</section>
 </main>;
}
