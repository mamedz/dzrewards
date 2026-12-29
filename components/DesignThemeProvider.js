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
      const config = data?.pages?.[pathname];
      if (!config) { setContentBlocks([]); return; }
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
      {contentBlocks.map((block,index)=><article key={block.id || index} className="card">
        {block.title ? <h2>{block.title}</h2> : null}
        {block.body ? <p style={{whiteSpace:"pre-wrap",lineHeight:1.9}}>{block.body}</p> : null}
      </article>)}
    </section> : null}
  </>;
}
