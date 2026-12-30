"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const [activeTool,setActiveTool]=useState("pages");
  const [refreshKey,setRefreshKey]=useState(0);
  const [selectedElement,setSelectedElement]=useState(null);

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
  function updateSelectedElement(key,value){
    if(!selectedElement?.selector)return;
    const overrides={...(config.elementOverrides||{}),[selectedElement.selector]:{...(config.elementOverrides?.[selectedElement.selector]||{}),[key]:value}};
    change("elementOverrides",overrides);
    setSelectedElement(old=>({...old,[key]:value}));
  }
  async function save(){setBusy(true);setError("");setNotice("");const {error:e}=await supabase.rpc("admin_save_dz_page_layout_draft",{p_pages:pagesConfig,p_menu:menu});setBusy(false);if(e)setError(e.message);else setNotice("حُفظت التعديلات كمسودة، ولم تُنشر للزوار.");}
  async function publish(){if(!window.confirm("سيتم نشر تصميم الصفحات والأقسام للزوار. هل تريد المتابعة؟"))return;setBusy(true);setError("");setNotice("");const {error:e}=await supabase.rpc("admin_publish_dz_page_layout");setBusy(false);if(e)setError(e.message);else setNotice("تم نشر التصميم بنجاح.");}
  async function restore(){if(!window.confirm("استعادة التصميم السابق؟"))return;setBusy(true);const {error:e}=await supabase.rpc("admin_restore_previous_dz_page_layout");const {data}=await supabase.rpc("admin_get_dz_page_layout_draft");if(!e){setPagesConfig(data?.pages||{});setMenu(data?.menu||[]);setNotice("تمت استعادة التصميم السابق.");}else setError(e.message);setBusy(false);}

  const tools=[["pages","إدارة الصفحات","▤"],["sections","إضافة الأقسام","＋"],["text","النصوص والعناوين","T"],["links","الأزرار والروابط","↗"],["images","الصور والبنرات","▧"],["colors","الألوان والتصميم العام","◉"],["fonts","الخطوط","Aa"],["layout","تخطيط الصفحة","▦"],["header","القائمة العلوية","☰"],["footer","القائمة السفلية","▱"],["device","إعدادات الهاتف والحاسوب","▣"],["advanced","إعدادات متقدمة","⚙"]];
  function selectTool(key){setActiveTool(key);if(key==="colors"||key==="device")setTab("theme");else setTab("elements");}
  return <main className="dz-studio-shell">
    <header className="dz-studio-topbar"><div className="dz-studio-brand"><strong>استوديو التصميم</strong><small>DZ REWARDS · VISUAL STUDIO</small></div>
      <div className="dz-studio-actions"><label className="dz-page-picker">الصفحة الحالية<select value={selected} onChange={e=>{setSelected(e.target.value);setRefreshKey(v=>v+1);}}>{pages.map(([href,label])=><option key={href} value={href}>{label}</option>)}</select></label>
        <button type="button" className={device==="desktop"?"dz-device active":"dz-device"} onClick={()=>setDevice("desktop")}>▣ حاسوب</button><button type="button" className={device==="mobile"?"dz-device active":"dz-device"} onClick={()=>setDevice("mobile")}>▯ هاتف</button>
        <button type="button" className="dz-action" onClick={()=>setRefreshKey(v=>v+1)}>↻ تحديث المعاينة</button><button type="button" className="dz-action" disabled={busy} onClick={save}>حفظ المسودة</button><button type="button" className="dz-action primary" disabled={busy} onClick={publish}>تطبيق التغييرات</button>
      </div><Link href="/admin/owner" className="dz-back">مركز المالك ←</Link>
    </header>
    {loading?<div className="dz-loading">جارٍ تحميل استوديو التصميم...</div>:<>
      {error?<p role="alert" className="form-message error">{error}</p>:null}{notice?<p role="status" className="form-message success">{notice}</p>:null}
      <div className="dz-studio-layout" dir="rtl">
        <div className="dz-right-panel"><aside className="dz-tools-rail"><div className="dz-tools-title">أدوات التصميم</div>{tools.map(([key,label,icon])=><button type="button" key={key} onClick={()=>selectTool(key)} className={activeTool===key?"dz-tool active":"dz-tool"}><span>{icon}</span>{label}</button>)}<button type="button" className="dz-tool restore" disabled={busy} onClick={restore}><span>⟲</span>استعادة التصميم السابق</button></aside>
        <aside className="dz-properties"><div className="dz-properties-head"><strong>{tools.find(t=>t[0]===activeTool)?.[1]||"خصائص العنصر"}</strong><small>نموذج مستقل — لا يتصل بالموقع الحقيقي</small></div>
          {selectedElement?<section className="dz-panel-section dz-selected-inspector"><h3>خصائص العنصر المحدد</h3><p style={mutedStyle}>{selectedElement.tag||"عنصر"} · {selectedElement.selector}</p>
            <label style={labelStyle}>النص أو المحتوى<input value={selectedElement.text||""} onChange={e=>updateSelectedElement("text",e.target.value)} style={fieldStyle}/></label>
            <div className="dz-property-grid"><label style={labelStyle}>الموضع الأفقي<input type="number" value={selectedElement.x||0} onChange={e=>updateSelectedElement("x",Number(e.target.value))} style={fieldStyle}/></label><label style={labelStyle}>الموضع العمودي<input type="number" value={selectedElement.y||0} onChange={e=>updateSelectedElement("y",Number(e.target.value))} style={fieldStyle}/></label>
            <label style={labelStyle}>العرض (px)<input type="number" min="40" max="1200" value={selectedElement.width??""} placeholder="تلقائي" onChange={e=>updateSelectedElement("width",e.target.value===""?null:Number(e.target.value))} style={fieldStyle}/></label><label style={labelStyle}>الارتفاع (px)<input type="number" min="20" max="900" value={selectedElement.height??""} placeholder="تلقائي" onChange={e=>updateSelectedElement("height",e.target.value===""?null:Number(e.target.value))} style={fieldStyle}/></label>
            <label style={labelStyle}>حجم الخط (px)<input type="number" min="8" max="80" value={selectedElement.fontSize??18} onChange={e=>updateSelectedElement("fontSize",Number(e.target.value))} style={fieldStyle}/></label><label style={labelStyle}>استدارة الحواف<input type="number" min="0" max="60" value={selectedElement.radius??12} onChange={e=>updateSelectedElement("radius",Number(e.target.value))} style={fieldStyle}/></label></div>
            <div className="dz-property-grid"><label style={labelStyle}>لون النص<input type="color" value={selectedElement.color||config.text} onChange={e=>updateSelectedElement("color",e.target.value)} style={fieldStyle}/></label><label style={labelStyle}>لون الخلفية<input type="color" value={selectedElement.background||config.surface} onChange={e=>updateSelectedElement("background",e.target.value)} style={fieldStyle}/></label></div>
            <label style={labelStyle}>محاذاة النص<select value={selectedElement.align||"right"} onChange={e=>updateSelectedElement("align",e.target.value)} style={fieldStyle}><option value="right">يمين</option><option value="center">وسط</option><option value="left">يسار</option></select></label>
            <div className="dz-block-actions"><button type="button" onClick={()=>{["x","y","width","height","fontSize","radius","color","background","align"].forEach(k=>updateSelectedElement(k,k==="x"||k==="y"?0:null));}}>إعادة ضبط</button><button type="button" onClick={()=>setSelectedElement(null)}>إلغاء التحديد</button></div></section>:null}
          {activeTool==="pages"?<section className="dz-panel-section"><h3>اختر الصفحة</h3>{pages.map(([href,label])=><button type="button" key={href} onClick={()=>setSelected(href)} className={selected===href?"dz-page-row active":"dz-page-row"}><span>{label}</span><small>{href}</small></button>)}</section>:null}
          {["sections","text","links"].includes(activeTool)?<section className="dz-panel-section"><h3>{activeTool==="sections"?"إضافة قسم":activeTool==="text"?"إضافة نص أو عنوان":"إضافة زر أو رابط"}</h3>
            <label style={labelStyle}>نوع العنصر<select value={activeTool==="sections"?"section":activeTool==="text"?"text":newType} onChange={e=>setNewType(e.target.value)} style={fieldStyle}><option value="section">قسم</option><option value="text">نص</option><option value="button">زر</option><option value="link">رابط</option></select></label>
            <label style={labelStyle}>العنوان<input value={newTitle} onChange={e=>setNewTitle(e.target.value)} style={fieldStyle} placeholder="العنوان"/></label><label style={labelStyle}>الوصف<textarea value={newBody} onChange={e=>setNewBody(e.target.value)} rows={3} style={fieldStyle} placeholder="النص أو الوصف"/></label>
            {activeTool==="links"||newType==="button"||newType==="link"?<label style={labelStyle}>الرابط<input value={newHref} onChange={e=>setNewHref(e.target.value)} style={fieldStyle} placeholder="/offers أو https://..."/></label>:null}
            <button type="button" className="btn" style={{width:"100%",marginTop:14}} onClick={()=>{if(activeTool==="sections")setNewType("section");else if(activeTool==="text")setNewType("text");else if(activeTool==="links"&&newType!=="button"&&newType!=="link")setNewType("button");addBlock();}}>＋ إضافة للصفحة</button>
            <h3 style={{marginTop:22}}>عناصر الصفحة ({blocks.length})</h3>{blocks.map((b,i)=><article className="dz-block-editor" key={b.id||i}><strong>{b.title||b.type||"عنصر"}</strong><input aria-label="عنوان العنصر" value={b.title||""} onChange={e=>updateBlock(b.id,"title",e.target.value)} style={fieldStyle}/><textarea aria-label="وصف العنصر" value={b.body||""} onChange={e=>updateBlock(b.id,"body",e.target.value)} rows={2} style={fieldStyle}/>{b.type==="button"||b.type==="link"?<input aria-label="الرابط" value={b.href||""} onChange={e=>updateBlock(b.id,"href",e.target.value)} style={fieldStyle}/>:null}<div className="dz-block-actions"><button type="button" onClick={()=>moveBlock(b.id,-1)} disabled={!i}>↑</button><button type="button" onClick={()=>moveBlock(b.id,1)} disabled={i===blocks.length-1}>↓</button><button type="button" onClick={()=>updateBlock(b.id,"visible",b.visible===false)}> {b.visible===false?"إظهار":"إخفاء"} </button><button type="button" onClick={()=>removeBlock(b.id)}>حذف</button></div></article>)}</section>:null}
          {activeTool==="colors"||activeTool==="device"?<section className="dz-panel-section"><h3>ألوان التصميم العام</h3><div className="dz-color-grid">{palette.map(([key,label])=><label key={key}>{label}<input type="color" value={config[key]||defaults[key]} onChange={e=>change(key,e.target.value)}/></label>)}</div><h3>نسخة الهاتف</h3>{[["bgMobile","خلفية الهاتف"],["surfaceMobile","البطاقات"],["greenMobile","الأخضر"],["goldMobile","الذهبي"]].map(([key,label])=><label key={key} style={labelStyle}>{label}<input type="color" value={config[key]||config[key.replace("Mobile","")]||defaults[key.replace("Mobile","")]} onChange={e=>change(key,e.target.value)} style={fieldStyle}/></label>)}<label style={labelStyle}>عرض محتوى الحاسوب<input type="number" value={config.contentWidth||1180} onChange={e=>change("contentWidth",e.target.value)} style={fieldStyle}/></label><label style={labelStyle}>عرض محتوى الهاتف<input type="number" value={config.contentWidthMobile||390} onChange={e=>change("contentWidthMobile",e.target.value)} style={fieldStyle}/></label><label style={labelStyle}>استدارة البطاقات<input type="number" value={config.radius||16} onChange={e=>change("radius",e.target.value)} style={fieldStyle}/></label></section>:null}
          {activeTool==="fonts"?<section className="dz-panel-section"><h3>الخطوط</h3><label style={labelStyle}>نوع الخط<select value={config.fontFamily||"system"} onChange={e=>change("fontFamily",e.target.value)} style={fieldStyle}><option value="system">افتراضي عربي</option><option value="Arial, sans-serif">Arial</option><option value="Tahoma, sans-serif">Tahoma</option><option value="Georgia, serif">Georgia</option></select></label><label style={labelStyle}>حجم النص الأساسي<input type="range" min="12" max="24" value={config.baseFontSize||16} onChange={e=>change("baseFontSize",Number(e.target.value))}/>{config.baseFontSize||16}px</label><label style={labelStyle}>وزن العناوين<select value={config.headingWeight||"800"} onChange={e=>change("headingWeight",e.target.value)} style={fieldStyle}><option value="600">متوسط</option><option value="700">عريض</option><option value="800">عريض جداً</option><option value="900">ثقيل</option></select></label></section>:null}
          {activeTool==="layout"?<section className="dz-panel-section"><h3>تخطيط النموذج</h3><label style={labelStyle}>المسافة بين العناصر<input type="range" min="4" max="40" value={config.itemGap||18} onChange={e=>change("itemGap",Number(e.target.value))}/>{config.itemGap||18}px</label><label style={labelStyle}>حشوة النموذج<input type="range" min="8" max="48" value={config.previewPadding||20} onChange={e=>change("previewPadding",Number(e.target.value))}/>{config.previewPadding||20}px</label><label style={labelStyle}>استدارة البطاقات<input type="range" min="0" max="36" value={config.radius||16} onChange={e=>change("radius",Number(e.target.value))}/>{config.radius||16}px</label><label style={labelStyle}>عرض الحاسوب<input type="number" min="600" max="1400" value={config.contentWidth||1180} onChange={e=>change("contentWidth",Number(e.target.value))} style={fieldStyle}/></label></section>:null}
          {activeTool==="images"?<section className="dz-panel-section"><h3>الصور والبنرات في النموذج</h3><p style={mutedStyle}>أضف رابط صورة HTTPS ليظهر في مساحة البنر التجريبية.</p><label style={labelStyle}>رابط صورة البنر<input value={config.bannerImage||""} onChange={e=>change("bannerImage",e.target.value)} placeholder="https://..." style={fieldStyle}/></label><label style={labelStyle}>نص بديل للصورة<input value={config.bannerAlt||""} onChange={e=>change("bannerAlt",e.target.value)} style={fieldStyle}/></label><button type="button" className="btn btn-outline" style={{marginTop:12}} onClick={()=>change("bannerImage","")}>إزالة الصورة</button></section>:null}
          {activeTool==="header"||activeTool==="footer"?<section className="dz-panel-section"><h3>{activeTool==="header"?"القائمة العلوية للنموذج":"القائمة السفلية للنموذج"}</h3><label style={labelStyle}>لون الخلفية<input type="color" value={config[activeTool+"Bg"]||config.surface} onChange={e=>change(activeTool+"Bg",e.target.value)} style={fieldStyle}/></label><label style={labelStyle}>لون النص<input type="color" value={config[activeTool+"Text"]||config.text} onChange={e=>change(activeTool+"Text",e.target.value)} style={fieldStyle}/></label><label style={labelStyle}>حجم النص<input type="range" min="10" max="22" value={config[activeTool+"FontSize"]||12} onChange={e=>change(activeTool+"FontSize",Number(e.target.value))}/></label><label style={labelStyle}>نص القائمة<input value={config[activeTool+"Label"]||""} onChange={e=>change(activeTool+"Label",e.target.value)} placeholder="اكتب النص هنا" style={fieldStyle}/></label></section>:null}
          {activeTool==="advanced"?<section className="dz-panel-section"><h3>إعدادات متقدمة للنموذج</h3><label style={labelStyle}>اتجاه المحتوى<select value={config.direction||"rtl"} onChange={e=>change("direction",e.target.value)} style={fieldStyle}><option value="rtl">من اليمين إلى اليسار</option><option value="ltr">من اليسار إلى اليمين</option></select></label><label style={labelStyle}>إظهار إطار العناصر<select value={config.showElementFrames===false?"off":"on"} onChange={e=>change("showElementFrames",e.target.value==="on")} style={fieldStyle}><option value="on">إظهار</option><option value="off">إخفاء</option></select></label><button type="button" className="btn btn-outline" style={{marginTop:12}} onClick={()=>{change("elementOverrides",{});setSelectedElement(null);}}>إعادة ضبط مواضع العناصر</button></section>:null}
          <div className="dz-panel-footer"><button type="button" className="btn btn-outline" disabled={busy} onClick={save}>حفظ المسودة</button><button type="button" className="btn" disabled={busy} onClick={publish}>تطبيق التغييرات</button></div>
        </aside></div>
        <section className="dz-preview-stage"><div className="dz-preview-heading"><div><strong>نموذج معاينة تجريبي</strong><small>اضغط على عنصر في النموذج لتحديده، واسحبه لتغيير مكانه.</small></div><span>{device==="mobile"?"عرض الهاتف":"عرض الحاسوب"}</span></div>
          <div className="dz-preview-frame-wrap"><PreviewMock config={config} device={device} pageLabel={pages.find(p=>p[0]===selected)?.[1]||"الرئيسية"} selectedElement={selectedElement} onSelect={setSelectedElement} onMove={item=>{const overrides={...(config.elementOverrides||{}),[item.selector]:{...((config.elementOverrides||{})[item.selector]||{}),x:item.x,y:item.y}};change("elementOverrides",overrides);setSelectedElement(item);}} /></div>
        </section>
        
      </div>
    </>}
    <style jsx>{`
      .dz-studio-shell{width:100%;min-height:100vh;background:#080d0b;color:#f5f8f6;padding:0 12px 24px;direction:rtl}
      .dz-studio-topbar{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:12px 8px;border-bottom:1px solid #26372e;position:sticky;top:0;z-index:30;background:rgba(7,12,10,.97);backdrop-filter:blur(14px)}
      .dz-studio-brand{display:flex;flex-direction:column;min-width:150px}.dz-studio-brand strong{font-size:19px}.dz-studio-brand small{color:#e0bd68;font-size:10px;letter-spacing:1px}
      .dz-studio-actions{display:flex;align-items:center;gap:7px;flex:1;flex-wrap:wrap}.dz-page-picker{display:flex;align-items:center;gap:8px;font-size:12px;color:#a4b2aa}.dz-page-picker select{background:#101a15;color:#fff;border:1px solid #31513e;border-radius:9px;padding:9px;min-width:145px}
      .dz-device,.dz-action,.dz-back{border:1px solid #31513e;background:#101a15;color:#f5f8f6;border-radius:9px;padding:9px 12px;font:inherit;font-size:12px;font-weight:800;cursor:pointer}.dz-device.active{background:#087c50;border-color:#16c784}.dz-action.primary{background:#e0bd68;color:#10150f;border-color:#e0bd68}.dz-action:disabled{opacity:.5}.dz-back{white-space:nowrap;text-decoration:none}
      .dz-studio-layout{display:grid;grid-template-columns:minmax(300px,370px) minmax(0,1fr);gap:12px;align-items:stretch;margin-top:12px;direction:rtl;min-height:calc(100vh - 105px)}
      .dz-right-panel{background:linear-gradient(160deg,#111b16,#0b120e);border:1px solid #26372e;border-radius:15px;padding:12px;max-height:calc(100vh - 120px);overflow:auto;position:sticky;top:95px;display:flex;flex-direction:column;gap:12px}.dz-tools-rail,.dz-properties{background:transparent;border:0;border-radius:0;padding:0;max-height:none;overflow:visible;position:static}
      .dz-tools-title{font-weight:900;font-size:16px;padding:8px 7px 14px;color:#e0bd68}.dz-tool{width:100%;display:flex;align-items:center;gap:12px;text-align:right;padding:12px 10px;margin:2px 0;border:0;border-bottom:1px solid #26372e;background:transparent;color:#e5eee8;border-radius:8px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.dz-tool span{width:25px;text-align:center;font-size:19px;color:#aab8af}.dz-tool.active{background:#087c50;color:white;border:1px solid #16c784}.dz-tool.restore{margin-top:12px;color:#e0bd68}
      .dz-preview-stage{min-width:0;background:#0b120e;border:1px solid #26372e;border-radius:15px;padding:12px;display:flex;flex-direction:column}.dz-preview-heading{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px}.dz-preview-heading div{display:flex;flex-direction:column;gap:3px}.dz-preview-heading small,.dz-properties-head small{font-size:11px;color:#a4b2aa}.dz-preview-heading>span{font-size:11px;color:#16c784}.dz-preview-frame-wrap{flex:1;min-height:720px;display:flex;justify-content:center;align-items:flex-start;background:#0d1510;border:1px solid #26372e;border-radius:12px;padding:12px;overflow:auto}.dz-live-frame{height:calc(100vh - 190px);min-height:700px;border:1px solid #31513e;border-radius:12px;background:#070c0a;box-shadow:0 15px 45px #0008;transition:width .2s}.dz-live-frame.desktop{width:100%}.dz-live-frame.mobile{width:390px;max-width:100%;min-height:760px;border:7px solid #29332e;border-radius:34px}
      .dz-properties{border-top:1px solid #26372e;padding-top:12px}.dz-properties-head{display:flex;flex-direction:column;gap:4px;padding:7px 5px 14px;border-bottom:1px solid #26372e}.dz-properties-head strong{font-size:17px}.dz-panel-section{padding:12px 3px}.dz-panel-section h3{font-size:14px;margin:8px 0}.dz-page-row{display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px;padding:11px 10px;margin:5px 0;background:#0a100d;color:#f5f8f6;border:1px solid #26372e;border-radius:9px;text-align:right;font:inherit;cursor:pointer}.dz-page-row small{color:#a4b2aa}.dz-page-row.active{border-color:#16c784;background:#0d2b1d}.dz-property-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dz-selected-inspector{border:1px solid #16c784;border-radius:12px;background:#0d2419;margin-top:10px}.dz-block-editor{padding:10px;margin-top:10px;border:1px solid #31513e;border-radius:10px;display:grid;gap:8px}.dz-block-actions{display:flex;gap:5px;flex-wrap:wrap}.dz-block-actions button{padding:7px 10px;background:#15231b;color:#fff;border:1px solid #31513e;border-radius:7px}.dz-color-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dz-color-grid label{display:grid;gap:6px;font-size:12px}.dz-color-grid input{width:100%;height:40px;padding:3px;background:#101a15;border:1px solid #31513e;border-radius:8px}.dz-panel-footer{display:grid;gap:8px;border-top:1px solid #26372e;padding:12px 3px}.dz-loading{padding:40px;text-align:center;color:#a4b2aa}
      @media(max-width:1050px){.dz-studio-layout{grid-template-columns:minmax(270px,330px) minmax(0,1fr)}.dz-right-panel{position:static;max-height:none}.dz-preview-stage{grid-column:auto;grid-row:auto}}
      @media(max-width:680px){.dz-studio-shell{padding:0 6px 18px}.dz-studio-topbar{position:static;gap:8px}.dz-studio-brand{width:100%}.dz-studio-actions{order:2}.dz-back{order:3}.dz-studio-layout{display:flex;flex-direction:column}.dz-right-panel{position:static;max-height:none;order:1}.dz-tools-rail{position:static;max-height:none;display:flex;flex-wrap:nowrap;overflow-x:auto;gap:5px;padding:8px}.dz-tools-title{display:none}.dz-tool{width:auto;min-width:max-content;display:flex;flex-direction:column;gap:4px;border:1px solid #26372e;padding:8px;font-size:10px}.dz-tool span{font-size:17px}.dz-preview-stage{order:2}.dz-properties{order:3;max-height:none}.dz-preview-frame-wrap{min-height:650px;padding:5px}.dz-live-frame.mobile{width:360px;min-height:700px}.dz-live-frame.desktop{min-height:600px}.dz-page-picker{width:100%;justify-content:space-between}.dz-page-picker select{flex:1}.dz-action,.dz-device{padding:8px;font-size:11px}}
    `}</style>
  </main>;
}


function PreviewMock({config,device,pageLabel,selectedElement,onSelect,onMove}) {
  const drag=useRef(null);
  const items=[
    {id:"brand",tag:"الشعار",text:"DZ Rewards",kind:"brand"},
    {id:"hero",tag:"العنوان الرئيسي",text:config.pageTitle||"اربح المكافآت بكل سهولة",kind:"heading"},
    {id:"description",tag:"الوصف",text:config.pageDescription||"أنجز العروض والمهام واجمع النقاط واستبدلها بالمكافآت.",kind:"text"},
    {id:"button",tag:"الزر الرئيسي",text:config.buttonText||"ابدأ الآن",kind:"button"},
    {id:"cards",tag:"بطاقات الخدمات",text:"العروض · المهام · السحب · الإحالات",kind:"cards"},
    {id:"banner",tag:"البنر",text:"مساحة صورة أو بنر ترويجي",kind:"banner"}
  ];
  const pos=id=>config.elementOverrides?.[id]||{};
  function select(item){const p=pos(item.id);onSelect({selector:item.id,tag:item.tag,text:p.text??item.text,x:Number(p.x)||0,y:Number(p.y)||0,...p});}
  function part(item,child,baseStyle={}) {
    const p=pos(item.id);
    if(p.hidden)return null;
    const style={position:"relative",transform:"translate("+(Number(p.x)||0)+"px,"+(Number(p.y)||0)+"px)",outline:selectedElement?.selector===item.id?"2px solid #16c784":"1px solid transparent",outlineOffset:3,borderRadius:(p.radius??12)+"px",cursor:"grab",touchAction:"none",width:p.width?Number(p.width)+"px":undefined,minHeight:p.height?Number(p.height)+"px":undefined,color:p.color||undefined,background:p.background||undefined,textAlign:p.align||"right",fontSize:p.fontSize?Number(p.fontSize)+"px":undefined,...baseStyle};
    return <div key={item.id} onClick={()=>select(item)} onPointerDown={e=>{if(e.button!==0&&e.pointerType==="mouse")return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const x=Number(p.x)||0,y=Number(p.y)||0;drag.current={id:item.id,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,baseX:x,baseY:y,moved:false};select(item);}} onPointerMove={e=>{const d=drag.current;if(!d||d.id!==item.id||d.pointerId!==e.pointerId)return;const x=Math.round(d.baseX+e.clientX-d.startX),y=Math.round(d.baseY+e.clientY-d.startY);if(Math.abs(e.clientX-d.startX)+Math.abs(e.clientY-d.startY)>2)d.moved=true;onMove({selector:item.id,tag:item.tag,text:p.text??item.text,x,y});}} onPointerUp={e=>{if(drag.current?.id===item.id&&drag.current.pointerId===e.pointerId)drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} style={style}>{child}</div>;
  }
  const phone=device==="mobile";
  const mockBlocks=(config.contentBlocks||[]).filter(b=>b&&b.visible!==false);
  return <div style={{width:phone?340:"100%",maxWidth:"100%",minHeight:phone?700:650,border:phone?"7px solid #29352e":"1px solid #31513e",borderRadius:phone?32:14,overflow:"hidden",background:config.bg,color:config.text,boxShadow:"0 15px 40px #0009",fontFamily:config.fontFamily==="system"?"inherit":config.fontFamily,fontSize:(config.baseFontSize||16)+"px",direction:config.direction||"rtl"}}>
    <div style={{height:55,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 14px",background:config.headerBg||config.surface,color:config.headerText||config.text,borderBottom:"2px solid "+config.green,fontSize:(config.headerFontSize||12)+"px"}}><b style={{color:config.gold,fontSize:16}}>✦ DZ Rewards</b><span>{config.headerLabel||pageLabel}</span><b>☰</b></div>
    <div style={{padding:(config.previewPadding||20),display:"grid",gap:(config.itemGap||18),textAlign:"right"}}>
      {part(items[0],<div style={{fontSize:18,fontWeight:900,color:config.gold}}>✦ DZ Rewards <small style={{display:"block",fontSize:10,color:config.muted}}>منصة المكافآت</small></div>)}
      {part(items[1],<h2 style={{fontSize:phone?24:34,fontWeight:Number(config.headingWeight||800),margin:"8px 0"}}>{pos("hero").text??items[1].text}</h2>)}
      {part(items[2],<p style={{fontSize:14,lineHeight:1.9,color:config.muted,margin:0}}>{pos("description").text??items[2].text}</p>)}
      {part(items[3],<button type="button" tabIndex={-1} style={{background:config.green,color:"#03150c",border:0,borderRadius:10,padding:"12px 20px",fontWeight:900}}>{pos("button").text??items[3].text} ←</button>)}
      {part(items[4],<div style={{display:"grid",gridTemplateColumns:phone?"repeat(2,1fr)":"repeat(4,1fr)",gap:8}}>{["العروض","المهام","السحب","الإحالات"].map((v,i)=><div key={v} style={{padding:14,background:config.surface,border:"1px solid "+config.border,borderRadius:10,textAlign:"center"}}><b style={{display:"block",fontSize:20,color:config.green}}>{["🎁","☑","▣","♧"][i]}</b>{v}</div>)}</div>)}
      {part(items[5],<div style={{minHeight:110,display:"grid",placeContent:"center",textAlign:"center",background:config.bannerImage?"center/cover no-repeat url("+config.bannerImage+")":"linear-gradient(135deg,#07341e,#0b1710)",border:"1px solid "+config.green,borderRadius:12,color:config.gold,fontSize:24,fontWeight:900}}>{config.bannerImage?<span style={{background:"#0009",padding:8}}>{config.bannerAlt||"بنر DZ Rewards"}</span>:<>✦ DZ Rewards <small style={{fontSize:11,color:config.muted}}>مساحة صورة أو بنر ترويجي</small></>}</div>)}
      {mockBlocks.map((block,index)=>{const item={id:"block-"+block.id,tag:block.type==="button"?"زر مضاف":block.type==="link"?"رابط مضاف":"قسم مضاف",text:block.title||block.body||"عنصر جديد"};return part(item,<div style={{padding:14,background:config.surface,border:"1px solid "+config.border,borderRadius:12}}><strong>{block.title}</strong>{block.body?<p style={{color:config.muted,margin:"8px 0"}}>{block.body}</p>:null}{block.type==="button"||block.type==="link"?<span style={{color:config.gold}}>{block.title||"فتح الرابط"} ↗</span>:null}</div>);})}
      <div style={{padding:14,borderTop:"1px solid "+config.border,background:config.footerBg||config.surface,color:config.footerText||config.muted,fontSize:(config.footerFontSize||11)+"px",textAlign:"center"}}>{config.footerLabel||"⌂ الرئيسية　🎁 العروض　☑ المهام　▣ السحب　♧ الإحالات"}</div>
    </div>
  </div>;
}

const labelStyle={display:"grid",gap:6,marginTop:12,fontSize:13,fontWeight:700};
const fieldStyle={width:"100%",minWidth:0,padding:10,background:"var(--bg)",color:"var(--text)",border:"1px solid var(--border)",borderRadius:9};
const mutedStyle={color:"var(--muted)",fontSize:12,lineHeight:1.8,marginTop:5};
