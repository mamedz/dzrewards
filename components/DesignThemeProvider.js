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
    function receivePreview(event) {
      if (event.origin !== window.location.origin || event.data?.type !== "dz-design-preview") return;
      const config = event.data.config || {};
      setContentBlocks(Array.isArray(config.contentBlocks) ? config.contentBlocks.filter(block => block && block.visible !== false) : []);
      const root = document.documentElement;
      ["bg","surface","green","gold","text","muted","border"].forEach(key => {
        const value = config[key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) root.style.setProperty("--page-" + key, value);
      });
      const width = Number(config.contentWidth);
      if (Number.isFinite(width) && width >= 320 && width <= 1600) root.style.setProperty("--page-content-width", width + "px");
      const radius = Number(config.radius);
      if (Number.isFinite(radius) && radius >= 0 && radius <= 40) root.style.setProperty("--page-radius", radius + "px");
      if (typeof config.pageTitle === "string" && config.pageTitle.trim()) document.title = config.pageTitle.trim() + " | DZ Rewards";
    }
    window.addEventListener("message", receivePreview);
    return () => window.removeEventListener("message", receivePreview);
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
      colorKeys.forEach(key => {
        const desktopValue = safeColor(config[key]);
        const mobileValue = safeColor(config[key + "Mobile"]);
        if (desktopValue) desktop["--page-" + key] = desktopValue;
        if (mobileValue) mobile["--page-" + key] = mobileValue;
      });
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
        (mobileCss ? "@media(max-width:767px){body{" + mobileCss + "}}" : "");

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
