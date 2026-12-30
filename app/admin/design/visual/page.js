"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../../lib/supabase";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";
const pages = [
  ["/", "الرئيسية"], ["/dashboard", "لوحة المستخدم"], ["/offers", "العروض"],
  ["/tasks", "المهام"], ["/wallet", "المحفظة"], ["/withdrawals", "السحب"],
  ["/referrals", "الإحالات"], ["/community", "المجتمع"], ["/about", "من نحن"],
  ["/contact", "اتصل بنا"], ["/support", "الدعم الفني"]
];
const defaults = { bg:"#070c0a", surface:"#101a15", green:"#16c784", gold:"#e0bd68", text:"#f5f8f6", muted:"#a4b2aa", border:"#31513e", contentWidth:"1180", radius:"16" };
const palette = [["bg","خلفية الموقع"],["surface","البطاقات"],["green","الأخضر"],["gold","الذهبي"],["text","النص"],["muted","النص الثانوي"],["border","الحدود"]];

export default function VisualDesignStudio() {
  const [selected,setSelected]=useState("/");
  const [pagesConfig,setPagesConfig]=useState({});
  const [menu,setMenu]=useState([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [newTitle,setNewTitle]=useState("");
  const [newBody,setNewBody]=useState("");
  const [newHref,setNewHref]=useState("");
  const [newType,setNewType]=useState("section");
  const [device,setDevice]=useState("desktop");
  const [tab,setTab]=useState("elements");
  const config=useMemo(()=>({...defaults,...(pagesConfig[selected]||{})}),[pagesConfig,selected]);
  const blocks=Array.isArray(config.contentBlocks)?config.contentBlocks:[];

  useEffect(()=>{
    let active=true;
    (async()=>{
      const {data:{user}}=await supabase.auth.getUser();
      if(!user){window.location.href="/login";return;}
      if(user.id!==OWNER_ID){window.location.href="/dashboard";return;}
      const {data,error:e}=await supabase.rpc("admin_get_dz_page_layout_draft");
      if(!active)return;
      if(e)setError("تعذر تحميل مسودة التصميم: "+e.message);
      else {setPagesConfig(data?.pages||{});setMenu(Array.isArray(data?.menu)?data.menu:[]);}
      setLoading(false);
    })();
    return()=>{active=false;};
  },[]);

  function change(key,value){setPagesConfig(old=>({...old,[selected]:{...(old[selected]||{}),[key]:value}}));}
  function addBlock(){
    const title=newTitle.trim(),body=newBody.trim(),href=newHref.trim();
    if(!title&&!body){setError("أدخل عنواناً أو نصاً للعنصر.");return;}
    if((newType==="button"||newType==="link")&&!/^\/(?!\/)[^\s]*$/.test(href)&&!/^https:\/\//i.test(href)){setError("أدخل رابطاً داخلياً يبدأ بـ / أو رابط HTTPS.");return;}
    change("contentBlocks",[...blocks,{id:crypto.randomUUID(),type:newType,title,body,href,visible:true}]);
    setNewTitle("");setNewBody("");setNewHref("");setError("");setNotice("أُضيف العنصر إلى المعاينة. احفظه كمسودة للاحتفاظ به.");
  }
  function updateBlock(id,key,value){change("contentBlocks",blocks.map(b=>b.id===id?{...b,[key]:value}:b));}
  function removeBlock(id){change("contentBlocks",blocks.filter(b=>b.id!==id));}
  function moveBlock(id,step){const next=[...blocks],i=next.findIndex(b=>b.id===id),j=i+step;if(i<0||j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];change("contentBlocks",next);}
  function applyPreview(){
    const root=document.documentElement;
    for(const key of ["bg","surface","green","gold","text","muted","border"])root.style.setProperty("--"+key,config[key]||defaults[key]);
  }
  useEffect(()=>{if(!loading)applyPreview();},[config,loading]);
  async function save(){setBusy(true);setError("");setNotice("");const {error:e}=await supabase.rpc("admin_save_dz_page_layout_draft",{p_pages:pagesConfig,p_menu:menu});setBusy(false);if(e)setError(e.message);else setNotice("حُفظت التعديلات كمسودة، ولم تُنشر للزوار.");}
  async function publish(){if(!window.confirm("سيتم نشر تصميم الصفحات والأقسام للزوار. هل تريد المتابعة؟"))return;setBusy(true);setError("");setNotice("");const {error:e}=await supabase.rpc("admin_publish_dz_page_layout");setBusy(false);if(e)setError(e.message);else setNotice("تم نشر التصميم بنجاح.");}
  async function restore(){if(!window.confirm("استعادة التصميم السابق؟"))return;setBusy(true);const {error:e}=await supabase.rpc("admin_restore_previous_dz_page_layout");const {data}=await supabase.rpc("admin_get_dz_page_layout_draft");if(!e){setPagesConfig(data?.pages||{});setMenu(data?.menu||[]);setNotice("تمت استعادة التصميم السابق.");}else setError(e.message);setBusy(false);}

  return <main className="container" style={{maxWidth:1500,paddingTop:18,paddingBottom:110,minHeight:"80vh"}}>
    <header className="site-header" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
      <div><p className="admin-kicker">DZ REWARDS / VISUAL BUILDER</p><h1 style={{fontSize:24}}>محرر التصميم المرئي</h1></div>
      <Link href="/admin/design" className="btn btn-outline">العودة إلى استوديو التصميم</Link>
    </header>
    {loading?<section className="card" style={{marginTop:18}}>جارٍ تحميل محرر التصميم...</section>:<>
      {error?<p role="alert" className="form-message error">{error}</p>:null}
      {notice?<p role="status" className="form-message success">{notice}</p>:null}
      <div className="dz-visual-workspace" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(330px,420px)",gap:16,alignItems:"start",marginTop:16,direction:"rtl"}}>
        <aside className="card dz-visual-tools" style={{padding:18,position:"sticky",top:12,maxHeight:"calc(100vh - 24px)",overflowY:"auto"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><h2 style={{fontSize:20}}>أدوات التصميم</h2><span className="admin-stat">تحكم المالك</span></div>
          <label style={labelStyle}>الصفحة المراد تصميمها
            <select value={selected} onChange={e=>setSelected(e.target.value)} style={fieldStyle}>{pages.map(([href,label])=><option key={href} value={href}>{label} — {href}</option>)}</select>
          </label>
          <div style={{display:"flex",gap:6,marginTop:14,flexWrap:"wrap"}}>
            <button type="button" className={tab==="elements"?"btn":"btn btn-outline"} onClick={()=>setTab("elements")}>العناصر والأقسام</button>
            <button type="button" className={tab==="theme"?"btn":"btn btn-outline"} onClick={()=>setTab("theme")}>التصميم العام</button>
          </div>
          {tab==="theme"?<section style={{marginTop:18}}>
            <h3>ألوان وهوية الصفحة</h3><p style={mutedStyle}>عند تعديل الصفحة الرئيسية، تُستخدم هذه الألوان كهوية عامة للموقع. المعاينة تتحدث فوراً.</p>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:12}}>
              {palette.map(([key,label])=><label key={key} style={labelStyle}>{label}<input type="color" value={config[key]||defaults[key]} onChange={e=>change(key,e.target.value)} style={{...fieldStyle,height:42,padding:4}}/></label>)}
            </div>
            <label style={labelStyle}>عرض المحتوى (px)<input type="number" min="320" max="1600" value={config.contentWidth||1180} onChange={e=>change("contentWidth",e.target.value)} style={fieldStyle}/></label>
            <label style={labelStyle}>استدارة البطاقات (px)<input type="number" min="0" max="40" value={config.radius||16} onChange={e=>change("radius",e.target.value)} style={fieldStyle}/></label>
            <h3 style={{marginTop:20}}>تخصيص الهاتف بشكل مستقل</h3>
            <p style={mutedStyle}>هذه الإعدادات تطبق على الهاتف فقط، ولا تغيّر نسخة الحاسوب.</p>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {[["bgMobile","خلفية الهاتف"],["surfaceMobile","بطاقات الهاتف"],["greenMobile","أخضر الهاتف"],["goldMobile","ذهبي الهاتف"]].map(([key,label])=><label key={key} style={labelStyle}>{label}<input type="color" value={config[key]||config[key.replace("Mobile","")]||defaults[key.replace("Mobile","")]} onChange={e=>change(key,e.target.value)} style={{...fieldStyle,height:42,padding:4}}/></label>)}
            </div>
            <label style={labelStyle}>عرض المحتوى على الهاتف (px)<input type="number" min="280" max="900" value={config.contentWidthMobile||390} onChange={e=>change("contentWidthMobile",e.target.value)} style={fieldStyle}/></label>
            <label style={labelStyle}>استدارة بطاقات الهاتف (px)<input type="number" min="0" max="40" value={config.radiusMobile||14} onChange={e=>change("radiusMobile",e.target.value)} style={fieldStyle}/></label>
            <h3 style={{marginTop:20}}>الأزرار والقائمة</h3>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {[["buttonBg","خلفية الأزرار"],["buttonText","نص الأزرار"],["buttonBorder","حدود الأزرار"],["menuBg","خلفية القائمة"],["menuText","نص القائمة"]].map(([key,label])=><label key={key} style={labelStyle}>{label}<input type="color" value={config[key]||defaults[key==="buttonBg"?"green":key==="buttonText"?"bg":key==="buttonBorder"?"green":key==="menuBg"?"surface":"text"]} onChange={e=>change(key,e.target.value)} style={{...fieldStyle,height:42,padding:4}}/></label>)}
            </div>
            <label style={labelStyle}>استدارة الأزرار (px)<input type="number" min="0" max="40" value={config.buttonRadius??12} onChange={e=>change("buttonRadius",e.target.value)} style={fieldStyle}/></label>
            <label style={labelStyle}>ارتفاع الأزرار (px)<input type="number" min="32" max="72" value={config.buttonHeight??46} onChange={e=>change("buttonHeight",e.target.value)} style={fieldStyle}/></label>
            <label style={labelStyle}>عرض القائمة (px)<input type="number" min="240" max="520" value={config.menuWidth??330} onChange={e=>change("menuWidth",e.target.value)} style={fieldStyle}/></label>
            <label style={labelStyle}>المسافة بين عناصر القائمة (px)<input type="number" min="0" max="24" value={config.menuItemGap??5} onChange={e=>change("menuItemGap",e.target.value)} style={fieldStyle}/></label>
            <button type="button" className="btn btn-outline" style={{marginTop:12}} onClick={()=>{for(const [key] of palette)change(key,defaults[key]);for(const key of ["bgMobile","surfaceMobile","greenMobile","goldMobile","contentWidthMobile","radiusMobile","buttonBg","buttonText","buttonBorder","menuBg","menuText","buttonRadius","buttonHeight","menuWidth","menuItemGap"])change(key,"");}}>استعادة الألوان والإعدادات الافتراضية</button>
          </section>:<section style={{marginTop:18}}>
            <h3>محتوى الصفحة</h3>
            <p style={mutedStyle}>غيّر عنوان الصفحة ووصفها، ثم أضف الأقسام والأزرار والروابط.</p>
            <label style={labelStyle}>عنوان الصفحة<input value={config.pageTitle||""} onChange={e=>change("pageTitle",e.target.value)} placeholder="عنوان الصفحة" style={fieldStyle}/></label>
            <label style={labelStyle}>وصف الصفحة<textarea value={config.pageDescription||""} onChange={e=>change("pageDescription",e.target.value)} rows={2} placeholder="وصف مختصر للصفحة" style={fieldStyle}/></label>
            <h3 style={{marginTop:20}}>إضافة عنصر جديد</h3><p style={mutedStyle}>أضف قسماً أو نصاً أو زراً أو رابطاً إلى محتوى الصفحة المحددة.</p>
            <label style={labelStyle}>نوع العنصر<select value={newType} onChange={e=>setNewType(e.target.value)} style={fieldStyle}><option value="section">قسم جديد</option><option value="text">نص</option><option value="button">زر</option><option value="link">رابط</option></select></label>
            <label style={labelStyle}>العنوان أو نص الزر<input value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="مثال: اكتشف العروض" style={fieldStyle}/></label>
            <label style={labelStyle}>الوصف<textarea value={newBody} onChange={e=>setNewBody(e.target.value)} rows={3} placeholder="اكتب وصفاً مختصراً (اختياري)" style={fieldStyle}/></label>
            {newType==="button"||newType==="link"?<label style={labelStyle}>الرابط<input value={newHref} onChange={e=>setNewHref(e.target.value)} placeholder="/offers أو https://..." style={fieldStyle}/></label>:null}
            <button type="button" className="btn" style={{width:"100%",marginTop:12}} onClick={addBlock}>＋ إضافة إلى الصفحة</button>
            <div style={{marginTop:22}}><h3>عناصر الصفحة ({blocks.length})</h3>
              {blocks.length?blocks.map((b,i)=><article key={b.id||i} style={{border:"1px solid var(--border)",borderRadius:12,padding:11,marginTop:9}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong>{b.title||b.type||"عنصر"}</strong><div style={{display:"flex",gap:4}}><button className="btn btn-outline" type="button" onClick={()=>moveBlock(b.id,-1)} disabled={!i}>↑</button><button className="btn btn-outline" type="button" onClick={()=>moveBlock(b.id,1)} disabled={i===blocks.length-1}>↓</button><button className="btn btn-outline" type="button" onClick={()=>removeBlock(b.id)}>حذف</button></div></div>
                <input aria-label="عنوان العنصر" value={b.title||""} onChange={e=>updateBlock(b.id,"title",e.target.value)} style={fieldStyle} placeholder="العنوان"/>
                <textarea aria-label="وصف العنصر" value={b.body||""} onChange={e=>updateBlock(b.id,"body",e.target.value)} style={fieldStyle} rows={2} placeholder="الوصف"/>
                {b.type==="button"||b.type==="link"?<input aria-label="رابط العنصر" value={b.href||""} onChange={e=>updateBlock(b.id,"href",e.target.value)} style={fieldStyle} placeholder="الرابط"/>:null}
                <label style={{display:"flex",gap:7,alignItems:"center",marginTop:8}}><input type="checkbox" checked={b.visible!==false} onChange={e=>updateBlock(b.id,"visible",e.target.checked)}/> إظهار العنصر</label>
              </article>):<p style={mutedStyle}>لا توجد عناصر مضافة لهذه الصفحة بعد.</p>}
            </div>
          </section>}
          <div style={{display:"grid",gap:8,marginTop:20,borderTop:"1px solid var(--border)",paddingTop:14}}>
            <button className="btn btn-outline" type="button" disabled={busy} onClick={save}>حفظ كمسودة</button>
            <button className="btn" type="button" disabled={busy} onClick={publish}>اعتماد ونشر التصميم</button>
            <button className="btn btn-outline" type="button" disabled={busy} onClick={restore}>استعادة التصميم السابق</button>
          </div>
        </aside>
        <section className="dz-visual-preview-column" style={{minWidth:0}}>
          <div className="card" style={{padding:14}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:12}}>
              <div><h2 style={{fontSize:20}}>معاينة مباشرة</h2><p style={mutedStyle}>تظهر تغييرات الألوان والعناصر هنا قبل الحفظ.</p></div>
              <div style={{display:"flex",gap:5}}><button className={device==="desktop"?"btn":"btn btn-outline"} onClick={()=>setDevice("desktop")} type="button">حاسوب</button><button className={device==="mobile"?"btn":"btn btn-outline"} onClick={()=>setDevice("mobile")} type="button">هاتف</button></div>
            </div>
            <div style={{background:"#080d0b",padding:12,borderRadius:16,overflow:"auto",border:"1px solid var(--border)"}}>
              <div style={{width:device==="mobile"?360:"100%",maxWidth:"100%",margin:"0 auto",minHeight:520,background:config.bg,color:config.text,border:"1px solid "+config.border,borderRadius:device==="mobile"?26:12,overflow:"hidden",fontFamily:"Cairo, sans-serif",boxShadow:"0 12px 35px #0006"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"13px 16px",background:config.surface,borderBottom:"1px solid "+config.border}}>
                  <strong style={{color:config.gold}}>DZ REWARDS</strong><span style={{color:config.muted,fontSize:12}}>☰</span>
                </div>
                <div style={{padding:device==="mobile"?16:25}}>
                  <div style={{padding:device==="mobile"?17:24,borderRadius:(device==="mobile"?(config.radiusMobile||config.radius):config.radius)+"px",background:"linear-gradient(135deg,"+(device==="mobile"?(config.surfaceMobile||config.surface):config.surface)+", "+(device==="mobile"?(config.bgMobile||config.bg):config.bg)+")",border:"1px solid "+config.border}}>
                    <small style={{color:device==="mobile"?(config.greenMobile||config.green):config.green}}>منصة المكافآت</small>
                    <h2 style={{fontSize:device==="mobile"?22:28,lineHeight:1.5,margin:"8px 0",color:config.text}}>{config.pageTitle||"اربح المكافآت بكل سهولة"}</h2>
                    <p style={{fontSize:13,lineHeight:1.9,color:config.muted}}>{config.pageDescription||"أنجز العروض والمهام واجمع النقاط واستبدلها بالمكافآت."}</p>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:15}}><span style={{background:config.green,color:"#04130c",padding:"8px 13px",borderRadius:9,fontWeight:800,fontSize:12}}>ابدأ الآن</span><span style={{border:"1px solid "+config.gold,color:config.gold,padding:"8px 13px",borderRadius:9,fontSize:12}}>اكتشف المزيد</span></div>
                  </div>
                  <div style={{marginTop:17,display:"grid",gap:10}}>
                    {blocks.filter(b=>b.visible!==false).map((b,i)=><div key={b.id||i} style={{padding:14,borderRadius:config.radius+"px",background:config.surface,border:"1px solid "+config.border}}>
                      {b.title?<h3 style={{fontSize:16,color:config.text,marginBottom:6}}>{b.title}</h3>:null}
                      {b.body?<p style={{fontSize:12,lineHeight:1.8,color:config.muted,whiteSpace:"pre-wrap"}}>{b.body}</p>:null}
                      {b.type==="button"&&b.href?<span style={{display:"inline-block",marginTop:10,padding:"8px 13px",background:config.green,color:"#04130c",borderRadius:9,fontWeight:800,fontSize:12}}> {b.title||"زر"} </span>:null}
                      {b.type==="link"&&b.href?<span style={{display:"inline-block",marginTop:10,color:config.gold,textDecoration:"underline",fontSize:12}}>{b.title||"رابط"} ↗</span>:null}
                    </div>)}
                    {!blocks.filter(b=>b.visible!==false).length?<div style={{padding:18,border:"1px dashed "+config.border,borderRadius:12,color:config.muted,textAlign:"center",fontSize:12}}>أضف أقساماً من لوحة الأدوات لتظهر هنا.</div>:null}
                  </div>
                </div>
                <div style={{padding:12,textAlign:"center",borderTop:"1px solid "+config.border,color:config.muted,fontSize:10}}>DZ Rewards · معاينة تصميمية</div>
              </div>
            </div>
            <p style={{fontSize:11,color:"var(--muted)",marginTop:10}}>هذه معاينة مرئية لعناصر التصميم المضافة وليست نسخة تفاعلية كاملة من الصفحة الأصلية.</p>
          </div>
        </section>
      </div>
    </>}
    <style jsx>{`
      @media(max-width:850px){.dz-visual-workspace{grid-template-columns:1fr!important}.dz-visual-tools{position:static!important;max-height:none!important;grid-row:1}.dz-visual-preview-column{grid-row:2}}
    `}</style>
  </main>;
}

const labelStyle={display:"grid",gap:6,marginTop:12,fontSize:13,fontWeight:700};
const fieldStyle={width:"100%",minWidth:0,padding:10,background:"var(--bg)",color:"var(--text)",border:"1px solid var(--border)",borderRadius:9};
const mutedStyle={color:"var(--muted)",fontSize:12,lineHeight:1.8,marginTop:5};
