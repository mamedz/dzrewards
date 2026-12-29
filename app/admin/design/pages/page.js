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
const defaults = { label:"", pageTitle:"", pageDescription:"", visible:true, bg:"", surface:"", green:"", gold:"", contentWidth:"1180", radius:"16", contentWidthMobile:"360", radiusMobile:"14", buttonBg:"", buttonText:"", buttonRadius:"12", buttonHeight:"46", buttonWidth:"auto", buttonBorder:"", menuBg:"", menuText:"", menuWidth:"320", menuMaxHeight:"70", menuRadius:"18", menuItemGap:"8" };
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
  const [newBlockTitle,setNewBlockTitle]=useState("");
  const [newBlockBody,setNewBlockBody]=useState("");
  const [newMenuLabel,setNewMenuLabel]=useState("");
  const [newMenuHref,setNewMenuHref]=useState("");
  const config=useMemo(()=>({...defaults,...(configs[selected]||{})}),[configs,selected]);

  useEffect(()=>{
    let active=true;
    (async()=>{
      const {data:user}=await supabase.auth.getUser();
      if(!user?.user){window.location.href="/login";return;}
      const {data:admin,error:authError}=await supabase.rpc("dz_has_admin_permission",{p_permission:"manage_design"});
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
  function addMenuItem(){const label=newMenuLabel.trim(),href=newMenuHref.trim();if(!label||!/^\\/[a-zA-Z0-9/_-]*$/.test(href)||menu.some(item=>item.href===href)){setError("أدخل اسماً ورابطاً داخلياً صحيحاً وغير مكرر.");return;}setMenu(old=>[...old,{href,label,icon:"🔹",visible:true,order:old.length+1,custom:true}]);setNewMenuLabel("");setNewMenuHref("");setError("");}
  function removeMenuItem(href){if(!window.confirm("حذف هذا الرابط من القائمة؟"))return;setMenu(old=>old.filter(item=>item.href!==href));}
  async function uploadMenuIcon(href,file){
    if(!file)return;
    if(!file.type.startsWith("image/")){setError("يرجى اختيار ملف صورة.");return;}
    setError("");setMessage("");
    try{
      const dataUrl=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(new Error("تعذرت قراءة الصورة."));
        reader.readAsDataURL(file);
      });
      const image=await new Promise((resolve,reject)=>{
        const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("الصورة غير صالحة."));
        img.src=dataUrl;
      });
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,128/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      const optimized=canvas.toDataURL("image/webp",0.78);
      if(optimized.length>180000){setError("حجم الصورة بعد الضغط كبير. اختر صورة أصغر.");return;}
      changeMenu(href,"icon",optimized);
      setMessage("تم تجهيز الأيقونة. اضغط «حفظ كمسودة» لحفظها.");
    }catch(err){setError(err.message||"تعذر تجهيز الصورة.");}
  }
  function addContentBlock(){const title=newBlockTitle.trim();const body=newBlockBody.trim();if(!title&&!body)return;const blocks=Array.isArray(config.contentBlocks)?config.contentBlocks:[];change("contentBlocks",[...blocks,{id:crypto.randomUUID(),title,body,visible:true}]);setNewBlockTitle("");setNewBlockBody("");}
  function updateContentBlock(id,key,value){const blocks=Array.isArray(config.contentBlocks)?config.contentBlocks:[];change("contentBlocks",blocks.map(block=>block.id===id?{...block,[key]:value}:block));}
  function deleteContentBlock(id){if(!window.confirm("هل تريد حذف هذا العنصر من الصفحة؟"))return;change("contentBlocks",(Array.isArray(config.contentBlocks)?config.contentBlocks:[]).filter(block=>block.id!==id));}
  function moveContentBlock(id,direction){const blocks=[...(Array.isArray(config.contentBlocks)?config.contentBlocks:[])];const index=blocks.findIndex(block=>block.id===id);const next=index+direction;if(index<0||next<0||next>=blocks.length)return;[blocks[index],blocks[next]]=[blocks[next],blocks[index]];change("contentBlocks",blocks);}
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
        <div style={{marginTop:20,padding:16,border:"1px solid var(--border)",borderRadius:14}}>
          <h3>إعدادات الهاتف المستقلة</h3>
          <p style={{color:"var(--muted)",marginTop:6}}>هذه القيم تطبق على الشاشات الصغيرة فقط، ولا تغيّر تصميم الحاسوب.</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12,marginTop:14}}>
            {["bg","surface","green","gold"].map(k=><label key={k}>{({bg:"خلفية الهاتف",surface:"بطاقات الهاتف",green:"الأخضر للهاتف",gold:"الذهبي للهاتف"})[k]}<div><input type="color" value={config[k+"Mobile"]||({bg:"#070c0a",surface:"#101a15",green:"#16c784",gold:"#e0bd68"})[k]} onChange={e=>change(k+"Mobile",e.target.value)}/><button className="btn btn-outline" type="button" onClick={()=>change(k+"Mobile","")} style={{marginInlineStart:8}}>مطابقة الحاسوب</button></div></label>)}
            <label>عرض المحتوى على الهاتف (بكسل)<input type="number" min="280" max="900" value={config.contentWidthMobile||"360"} onChange={e=>change("contentWidthMobile",e.target.value)} style={inputStyle}/></label>
            <label>استدارة البطاقات على الهاتف<input type="number" min="0" max="40" value={config.radiusMobile||"14"} onChange={e=>change("radiusMobile",e.target.value)} style={inputStyle}/></label>
          </div>
        </div>
        <p style={{color:"var(--muted)",marginTop:14}}>إعدادات الحاسوب والهاتف محفوظة بشكل مستقل لكل صفحة. اترك لون الهاتف على «مطابقة الحاسوب» لاستخدام اللون العام.</p>
      </section>
      <section className="card" style={{marginTop:18}}>
        <h2>محرر محتوى الصفحة</h2>
        <p style={{color:"var(--muted)"}}>أضف عناوين ونصوصاً وأقساماً، وعدّلها أو احذفها. تظهر العناصر المنشورة أسفل محتوى الصفحة المحددة دون استبدال وظائفها الأصلية.</p>
        <div style={{display:"grid",gap:10,marginTop:14}}>
          {(Array.isArray(config.contentBlocks)?config.contentBlocks:[]).map((block,index)=><article key={block.id} style={{border:"1px solid var(--border)",borderRadius:12,padding:12,display:"grid",gap:9}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}><strong>عنصر {index+1}</strong><div style={{display:"flex",gap:6}}><button type="button" className="btn btn-outline" onClick={()=>moveContentBlock(block.id,-1)} disabled={index===0}>↑</button><button type="button" className="btn btn-outline" onClick={()=>moveContentBlock(block.id,1)} disabled={index===(config.contentBlocks.length-1)}>↓</button><button type="button" className="btn btn-outline" onClick={()=>deleteContentBlock(block.id)}>حذف</button></div></div>
            <label>العنوان<input value={block.title||""} onChange={event=>updateContentBlock(block.id,"title",event.target.value)} style={inputStyle}/></label>
            <label>النص أو الوصف<textarea value={block.body||""} rows={3} onChange={event=>updateContentBlock(block.id,"body",event.target.value)} style={inputStyle}/></label>
            <label><input type="checkbox" checked={block.visible!==false} onChange={event=>updateContentBlock(block.id,"visible",event.target.checked)}/> إظهار هذا العنصر عند النشر</label>
          </article>)}
          <div style={{border:"1px dashed var(--border)",borderRadius:12,padding:12,display:"grid",gap:9}}>
            <strong>إضافة عنصر جديد</strong>
            <input value={newBlockTitle} onChange={event=>setNewBlockTitle(event.target.value)} placeholder="عنوان العنصر" style={inputStyle}/>
            <textarea value={newBlockBody} onChange={event=>setNewBlockBody(event.target.value)} placeholder="اكتب النص أو الوصف هنا" rows={3} style={inputStyle}/>
            <button type="button" className="btn" onClick={addContentBlock} disabled={!newBlockTitle.trim()&&!newBlockBody.trim()}>＋ إضافة إلى الصفحة</button>
          </div>
        </div>
      </section>
      {selected==="/" ? <section className="card" style={{marginTop:18}}>
        <h2>التخصيص المتقدم للأزرار والقائمة</h2>
        <p style={{color:"var(--muted)"}}>تطبق هذه الخيارات على الموقع، مع أحجام منفصلة للهاتف عبر قواعد العرض المتجاوب.</p>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12,marginTop:14}}>
          <label>خلفية الأزرار<input type="color" value={config.buttonBg||"#16c784"} onChange={e=>change("buttonBg",e.target.value)} style={inputStyle}/></label>
          <label>لون نص الأزرار<input type="color" value={config.buttonText||"#07110b"} onChange={e=>change("buttonText",e.target.value)} style={inputStyle}/></label>
          <label>لون حدود الأزرار<input type="color" value={config.buttonBorder||"#16c784"} onChange={e=>change("buttonBorder",e.target.value)} style={inputStyle}/></label>
          <label>استدارة الأزرار (0–40)<input type="number" min="0" max="40" value={config.buttonRadius||12} onChange={e=>change("buttonRadius",e.target.value)} style={inputStyle}/></label>
          <label>ارتفاع الأزرار (32–72px)<input type="number" min="32" max="72" value={config.buttonHeight||46} onChange={e=>change("buttonHeight",e.target.value)} style={inputStyle}/></label>
          <label>عرض الأزرار<select value={config.buttonWidth||"auto"} onChange={e=>change("buttonWidth",e.target.value)} style={inputStyle}><option value="auto">حسب المحتوى</option><option value="100%">بعرض كامل</option></select></label>
          <label>خلفية القائمة<input type="color" value={config.menuBg||"#101a15"} onChange={e=>change("menuBg",e.target.value)} style={inputStyle}/></label>
          <label>لون نص القائمة<input type="color" value={config.menuText||"#f5f8f6"} onChange={e=>change("menuText",e.target.value)} style={inputStyle}/></label>
          <label>عرض القائمة (240–520px)<input type="number" min="240" max="520" value={config.menuWidth||320} onChange={e=>change("menuWidth",e.target.value)} style={inputStyle}/></label>
          <label>أقصى ارتفاع القائمة (%)<input type="number" min="35" max="90" value={config.menuMaxHeight||70} onChange={e=>change("menuMaxHeight",e.target.value)} style={inputStyle}/></label>
          <label>استدارة القائمة<input type="number" min="0" max="36" value={config.menuRadius||18} onChange={e=>change("menuRadius",e.target.value)} style={inputStyle}/></label>
          <label>المسافة بين عناصر القائمة<input type="number" min="0" max="24" value={config.menuItemGap||8} onChange={e=>change("menuItemGap",e.target.value)} style={inputStyle}/></label>
        </div>
        <div style={{marginTop:18,padding:14,border:"1px solid var(--border)",borderRadius:14}}>
          <strong>معاينة مباشرة</strong>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:12,background:config.menuBg||"#101a15",color:config.menuText||"#f5f8f6",padding:14,borderRadius:Number(config.menuRadius)||18,width:"min(100%,520px)"}}>
            <span style={{flexBasis:"100%"}}>☰ القائمة التجريبية</span><span>🏠 الرئيسية</span><span>🎁 العروض</span>
          </div>
          <button type="button" style={{marginTop:12,background:config.buttonBg||"#16c784",color:config.buttonText||"#07110b",border:"1px solid "+(config.buttonBorder||"#16c784"),borderRadius:Number(config.buttonRadius)||12,height:Number(config.buttonHeight)||46,padding:"0 22px",width:config.buttonWidth||"auto"}}>زر تجريبي</button>
        </div>
      </section> : null}
      <section className="card" style={{marginTop:18}}>
        <h2>إدارة عناصر قائمة ☰</h2><p style={{color:"var(--muted)"}}>غيّر الاسم، أظهر أو أخفِ العنصر، وحدد ترتيبه. الروابط الأصلية ووظائف الحساب تبقى محفوظة.</p>
        <div style={{display:"grid",gap:10,marginTop:14}}>
          {menu.map((item,i)=><div key={item.href} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(90px,1fr))",gap:8,alignItems:"center",padding:10,border:"1px solid var(--border)",borderRadius:10}}>
            <strong>{pages.find(p=>p[0]===item.href)?.[1]||item.href}</strong>
            <input value={item.label||""} onChange={e=>changeMenu(item.href,"label",e.target.value)} aria-label={"اسم "+item.href} style={inputStyle}/>
            <div style={{display:"grid",gap:6}}>
              <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                {String(item.icon||"").startsWith("data:image/")?<img src={item.icon} alt="" style={{width:34,height:34,objectFit:"contain",borderRadius:8,background:"rgba(255,255,255,.06)"}}/>:<span style={{fontSize:24,minWidth:34,textAlign:"center"}}>{item.icon||iconDefaults[item.href]||"🔹"}</span>}
                <select value={String(item.icon||"").startsWith("data:image/")?"custom":(item.icon||iconDefaults[item.href]||"🔹")} onChange={e=>changeMenu(item.href,"icon",e.target.value)} aria-label={"أيقونة "+item.href} style={{...inputStyle,flex:1,minWidth:90}}>
                  {iconOptions.map(icon=><option key={icon} value={icon}>{icon}</option>)}
                  {String(item.icon||"").startsWith("data:image/")?<option value="custom">أيقونتي المرفوعة</option>:null}
                </select>
              </div>
              <label style={{fontSize:12,color:"var(--muted)"}}>رفع أيقونة من جهازك
                <input type="file" accept="image/*" onChange={event=>{uploadMenuIcon(item.href,event.target.files?.[0]);event.target.value="";}} style={{...inputStyle,fontSize:12}}/>
              </label>
              {String(item.icon||"").startsWith("data:image/")?<button type="button" className="btn btn-outline" onClick={()=>changeMenu(item.href,"icon",iconDefaults[item.href]||"🔹")}>إزالة الصورة</button>:null}
            </div>
            <input type="number" min="1" max="30" value={item.order??i+1} onChange={e=>changeMenu(item.href,"order",Number(e.target.value))} aria-label="الترتيب" style={inputStyle}/>
            <label style={{whiteSpace:"nowrap"}}><input type="checkbox" checked={item.visible!==false} onChange={e=>changeMenu(item.href,"visible",e.target.checked)}/> ظاهر</label>{item.custom?<button type="button" className="btn btn-outline" onClick={()=>removeMenuItem(item.href)}>حذف</button>:null}
          </div>)}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:8,padding:12,border:"1px dashed var(--border)",borderRadius:12}}>
            <strong style={{gridColumn:"1/-1"}}>إضافة زر / رابط جديد إلى القائمة</strong>
            <input value={newMenuLabel} onChange={e=>setNewMenuLabel(e.target.value)} placeholder="اسم الزر" style={inputStyle}/>
            <input value={newMenuHref} onChange={e=>setNewMenuHref(e.target.value)} placeholder="الرابط الداخلي مثل /about" style={inputStyle}/>
            <button type="button" className="btn" onClick={addMenuItem} disabled={!newMenuLabel.trim()||!newMenuHref.trim()}>＋ إضافة الزر</button>
          </div>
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
