"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "../lib/supabase";

const colorKeys = ["bg", "surface", "green", "gold"];
const defaults = { bg: "#070c0a", surface: "#101a15", green: "#16c784", gold: "#e0bd68" };

function safeColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}
function safeNumber(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export default function DesignThemeProvider({ children }) {
  const pathname = usePathname();
  const [contentBlocks, setContentBlocks] = useState([]);

  useEffect(() => {
    let editing = false;
    let currentConfig = {};
    let selectedNode = null;
    let drag = null;
    const originalOutline = new WeakMap();
    function makeSelector(node) {
      const parts = [];
      let current = node;
      while (current && current !== document.body && parts.length < 8) {
        const parent = current.parentElement;
        if (!parent) break;
        parts.unshift(Array.prototype.indexOf.call(parent.children, current));
        current = parent;
      }
      return parts.join(".");
    }
    function findSelector(selector) {
      let node = document.body;
      for (const part of String(selector || "").split(".")) {
        const index = Number(part);
        if (!Number.isInteger(index) || !node?.children?.[index]) return null;
        node = node.children[index];
      }
      return node;
    }
    function applyConfig(config) {
      currentConfig = config || {};
      const root = document.documentElement;
      ["bg","surface","green","gold","text","muted","border"].forEach(key => {
        const value = currentConfig[key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) root.style.setProperty("--page-" + key, value);
      });
      const width = Number(currentConfig.contentWidth);
      if (Number.isFinite(width) && width >= 320 && width <= 1600) root.style.setProperty("--page-content-width", width + "px");
      const radius = Number(currentConfig.radius);
      if (Number.isFinite(radius) && radius >= 0 && radius <= 40) root.style.setProperty("--page-radius", radius + "px");
      Object.entries(currentConfig.elementOverrides || {}).forEach(([selector, override]) => {
        const node = findSelector(selector);
        if (!node || !override) return;
        if (typeof override.text === "string") node.textContent = override.text;
        const x = Number(override.x) || 0, y = Number(override.y) || 0;
        node.style.transform = "translate(" + x + "px," + y + "px)";
      });
      if (typeof currentConfig.pageTitle === "string" && currentConfig.pageTitle.trim()) document.title = currentConfig.pageTitle.trim() + " | DZ Rewards";
      setContentBlocks(Array.isArray(currentConfig.contentBlocks) ? currentConfig.contentBlocks.filter(block => block && block.visible !== false) : []);
    }
    function describe(node) {
      const selector = makeSelector(node);
      const override = currentConfig.elementOverrides?.[selector] || {};
      return {selector,tag:node.tagName?.toLowerCase(),text:override.text ?? (node.innerText || node.textContent || "").trim().slice(0,180),x:Number(override.x)||0,y:Number(override.y)||0};
    }
    function onClick(event) {
      if (!editing) return;
      const node = event.target.closest("body *");
      if (!node || node === document.body || node.closest("script,style,iframe")) return;
      event.preventDefault(); event.stopPropagation();
      if (selectedNode?.dataset) selectedNode.style.outline = originalOutline.get(selectedNode) || "";
      selectedNode = node;
      if (!originalOutline.has(node)) originalOutline.set(node, node.style.outline || "");
      node.style.outline = "2px dashed #16c784";
      window.parent.postMessage({type:"dz-design-element-selected",element:describe(node)}, window.location.origin);
    }
    function onPointerDown(event) {
      if (!editing || !selectedNode || event.target !== selectedNode && !selectedNode.contains(event.target)) return;
      if (event.button !== 0) return;
      drag = {x:event.clientX,y:event.clientY,baseX:describe(selectedNode).x,baseY:describe(selectedNode).y};
      selectedNode.setPointerCapture?.(event.pointerId);
    }
    function onPointerMove(event) {
      if (!drag || !selectedNode) return;
      const x = Math.round(drag.baseX + event.clientX - drag.x);
      const y = Math.round(drag.baseY + event.clientY - drag.y);
      selectedNode.style.transform = "translate(" + x + "px," + y + "px)";
      selectedNode.dataset.dzDragX = String(x); selectedNode.dataset.dzDragY = String(y);
    }
    function onPointerUp() {
      if (!drag || !selectedNode) return;
      const x = Number(selectedNode.dataset.dzDragX ?? drag.baseX), y = Number(selectedNode.dataset.dzDragY ?? drag.baseY);
      drag = null;
      window.parent.postMessage({type:"dz-design-element-moved",element:{...describe(selectedNode),x,y}}, window.location.origin);
    }
    function receivePreview(event) {
      if (event.origin !== window.location.origin || event.data?.type !== "dz-design-preview") return;
      editing = event.data.editing === true;
      applyConfig(event.data.config || {});
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("message", receivePreview);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("message", receivePreview);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const styleId = "dz-route-design-overrides";
    let style = document.getElementById(styleId);
    if (!style) {
      style = document.createElement("style");
      style.id = styleId;
      document.head.appendChild(style);
    }
    style.textContent = "";
    supabase.rpc("get_dz_page_layout_settings").then(({ data, error }) => {
      if (!active) return;
      if (error) { setContentBlocks([]); return; }
      const globalConfig = data?.pages?.["/"] || {};
      const routeConfig = data?.pages?.[pathname] || {};
      const config = { ...globalConfig, ...routeConfig };
      if (!Object.keys(config).length) { setContentBlocks([]); return; }
      setContentBlocks(Array.isArray(config.contentBlocks) ? config.contentBlocks.filter(block => block && block.visible !== false) : []);

      const desktop = {};
      const mobile = {};
      ["bg","surface","green","gold","text","muted","border"].forEach(key => {
        const desktopValue = safeColor(config[key]);
        const mobileValue = safeColor(config[key + "Mobile"]);
        if (desktopValue) { desktop["--page-" + key] = desktopValue; desktop["--" + key] = desktopValue; }
        if (mobileValue) { mobile["--page-" + key] = mobileValue; mobile["--" + key] = mobileValue; }
      });
      const fontMap = { system: "'Cairo',sans-serif", "Arial, sans-serif":"Arial,sans-serif", "Tahoma, sans-serif":"Tahoma,sans-serif", "Georgia, serif":"Georgia,serif" };
      const font = fontMap[config.fontFamily];
      if (font) desktop["--dz-font-family"] = font;
      const baseFont = safeNumber(config.baseFontSize,12,24);
      const headingWeight = safeNumber(config.headingWeight,600,900);
      if (baseFont) desktop["--dz-base-font-size"] = baseFont + "px";
      if (headingWeight) desktop["--dz-heading-weight"] = headingWeight;
      const buttonBg=safeColor(config.buttonBg),buttonText=safeColor(config.buttonText),buttonBorder=safeColor(config.buttonBorder);
      const menuBg=safeColor(config.menuBg),menuText=safeColor(config.menuText);
      if(buttonBg)desktop["--dz-button-bg"]=buttonBg;
      if(buttonText)desktop["--dz-button-text"]=buttonText;
      if(buttonBorder)desktop["--dz-button-border"]=buttonBorder;
      if(menuBg)desktop["--dz-menu-bg"]=menuBg;
      if(menuText)desktop["--dz-menu-text"]=menuText;
      const safeLength=(value,min,max,unit="px")=>{const n=Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n+unit:null;};
      const buttonRadius=safeLength(config.buttonRadius,0,40),buttonHeight=safeLength(config.buttonHeight,32,72);
      const menuWidth=safeLength(config.menuWidth,240,520),menuRadius=safeLength(config.menuRadius,0,36),menuGap=safeLength(config.menuItemGap,0,24);
      if(buttonRadius)desktop["--dz-button-radius"]=buttonRadius;
      if(buttonHeight)desktop["--dz-button-height"]=buttonHeight;
      if(config.buttonWidth==="100%")desktop["--dz-button-width"]="100%";
      if(menuWidth)desktop["--dz-menu-width"]=menuWidth;
      if(menuRadius)desktop["--dz-menu-radius"]=menuRadius;
      if(menuGap)desktop["--dz-menu-gap"]=menuGap;
      const desktopGap=safeLength(config.itemGap,4,40),desktopPadding=safeLength(config.previewPadding,8,48);
      if(desktopGap)desktop["--dz-item-gap"]=desktopGap;
      if(desktopPadding)desktop["--dz-content-padding"]=desktopPadding;
      const desktopWidth = safeNumber(config.contentWidth, 320, 1600);
      const mobileWidth = safeNumber(config.contentWidthMobile, 280, 900);
      const desktopRadius = safeNumber(config.radius, 0, 40);
      const mobileRadius = safeNumber(config.radiusMobile, 0, 40);
      if (desktopWidth !== null) desktop["--page-content-width"] = desktopWidth + "px";
      if (mobileWidth !== null) mobile["--page-content-width"] = mobileWidth + "px";
      if (desktopRadius !== null) desktop["--page-radius"] = desktopRadius + "px";
      if (mobileRadius !== null) mobile["--page-radius"] = mobileRadius + "px";

      const safeLength = (value,min,max,unit="px") => { const n=Number(value); return Number.isFinite(n)&&n>=min&&n<=max?n+unit:null; };
      const buttonBg=safeColor(config.buttonBg),buttonText=safeColor(config.buttonText),buttonBorder=safeColor(config.buttonBorder);
      const menuBg=safeColor(config.menuBg),menuText=safeColor(config.menuText);
      if(buttonBg)desktop["--dz-button-bg"]=buttonBg;
      if(buttonText)desktop["--dz-button-text"]=buttonText;
      if(buttonBorder)desktop["--dz-button-border"]=buttonBorder;
      if(menuBg)desktop["--dz-menu-bg"]=menuBg;
      if(menuText)desktop["--dz-menu-text"]=menuText;
      const buttonRadius=safeLength(config.buttonRadius,0,40),buttonHeight=safeLength(config.buttonHeight,32,72),menuWidth=safeLength(config.menuWidth,240,520),menuRadius=safeLength(config.menuRadius,0,36),menuGap=safeLength(config.menuItemGap,0,24);
      const menuHeight=safeLength(config.menuMaxHeight,35,90,"%");
      if(buttonRadius)desktop["--dz-button-radius"]=buttonRadius;
      if(buttonHeight)desktop["--dz-button-height"]=buttonHeight;
      if(config.buttonWidth==="100%")desktop["--dz-button-width"]="100%";
      if(menuWidth)desktop["--dz-menu-width"]=menuWidth;
      if(menuHeight)desktop["--dz-menu-max-height"]=menuHeight;
      if(menuRadius)desktop["--dz-menu-radius"]=menuRadius;
      if(menuGap)desktop["--dz-menu-gap"]=menuGap;
      const toCss = values => Object.entries(values).map(([key, value]) => key + ":" + value).join(";");
      const desktopCss = toCss(desktop);
      const mobileCss = toCss(mobile);
      style.textContent =
        (desktopCss ? "body{" + desktopCss + "}" : "") +
        (mobileCss ? "@media(max-width:767px){body{" + mobileCss + "}}" : "") +
        "body{font-family:var(--dz-font-family,inherit);font-size:var(--dz-base-font-size,inherit)}" +
        "h1,h2,h3,.hero h1,.section-title{font-weight:var(--dz-heading-weight,inherit)}" +
        ".btn,button.btn{border-radius:var(--dz-button-radius,12px);min-height:var(--dz-button-height,46px);background:var(--dz-button-bg,var(--green));color:var(--dz-button-text,#06130d);border-color:var(--dz-button-border,var(--green));}" +
        ".global-menu{width:var(--dz-menu-width,min(330px,calc(100vw - 32px)));border-radius:var(--dz-menu-radius,20px);background:var(--dz-menu-bg,#101a15);color:var(--dz-menu-text,inherit);gap:var(--dz-menu-gap,5px)}" +
        ".container{max-width:var(--page-content-width,1160px)}" +
        ".card{border-radius:var(--page-radius,20px)}";

      if (typeof config.pageTitle === "string" && config.pageTitle.trim()) {
        document.title = config.pageTitle.trim() + " | DZ Rewards";
      }
      if (typeof config.pageDescription === "string") {
        let meta = document.querySelector('meta[name="description"]');
        if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
        meta.content = config.pageDescription;
      }
    }).catch(() => { if (active) setContentBlocks([]); });

    return () => { active = false; };
  }, [pathname]);

  return <>
    {children}
    {contentBlocks.length ? <section className="container" aria-label="محتوى إضافي" style={{paddingTop:20,paddingBottom:32,display:"grid",gap:14}}>
      {contentBlocks.map((block,index)=>{
        const href = typeof block.href === "string" && (/^\/(?!\/)[^\s]*$/.test(block.href) || /^https:\/\//i.test(block.href)) ? block.href : "";
        return <article key={block.id || index} className="card">
          {block.title ? <h2>{block.title}</h2> : null}
          {block.body ? <p style={{whiteSpace:"pre-wrap",lineHeight:1.9}}>{block.body}</p> : null}
          {href && block.type === "button" ? <a className="btn" href={href} style={{marginTop:14}}>{block.title || "افتح الرابط"}</a> : null}
          {href && block.type === "link" ? <a href={href} style={{display:"inline-block",marginTop:12,color:"var(--gold)",textDecoration:"underline"}}>{block.title || "افتح الرابط"} ←</a> : null}
        </article>;
      })}
    </section> : null}
  </>;
}
