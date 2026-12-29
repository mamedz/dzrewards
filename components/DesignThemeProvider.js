"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "../lib/supabase";

const colorKeys = ["bg","surface","green","gold"];

export default function DesignThemeProvider({ children }) {
  const pathname = usePathname();
  const [contentBlocks, setContentBlocks] = useState([]);
  useEffect(() => {
    let active = true;
    const root = document.documentElement;
    colorKeys.forEach(key => root.style.removeProperty("--page-" + key));
    root.style.removeProperty("--page-content-width");
    root.style.removeProperty("--page-radius");
    supabase.rpc("get_dz_page_layout_settings").then(({ data, error }) => {
      if (!active || error) return;
      const config = data?.pages?.[pathname];
      if (!config) { setContentBlocks([]); return; }
      setContentBlocks(Array.isArray(config.contentBlocks) ? config.contentBlocks.filter(block => block && block.visible !== false) : []);
      colorKeys.forEach(key => {
        const value = config[key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
          root.style.setProperty("--page-" + key, value);
        }
      });
      const width = Number(config.contentWidth);
      if (Number.isFinite(width) && width >= 320 && width <= 1600) {
        root.style.setProperty("--page-content-width", width + "px");
      }
      const radius = Number(config.radius);
      if (Number.isFinite(radius) && radius >= 0 && radius <= 40) {
        root.style.setProperty("--page-radius", radius + "px");
      }
      if (typeof config.pageTitle === "string" && config.pageTitle.trim()) {
        document.title = config.pageTitle.trim() + " | DZ Rewards";
      }
      if (typeof config.pageDescription === "string") {
        let meta = document.querySelector('meta[name="description"]');
        if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
        meta.content = config.pageDescription;
      }
    });
    return () => { active = false; };
  }, [pathname]);

  return <>
    {children}
    {contentBlocks.length ? <section className="container" aria-label="محتوى إضافي" style={{maxWidth:"var(--page-content-width, 1180px)",paddingTop:20,paddingBottom:32,display:"grid",gap:14}}>
      {contentBlocks.map((block,index)=><article key={block.id || index} className="card" style={{borderRadius:"var(--page-radius, 16px)"}}>
        {block.title ? <h2>{block.title}</h2> : null}
        {block.body ? <p style={{whiteSpace:"pre-wrap",lineHeight:1.9}}>{block.body}</p> : null}
      </article>)}
    </section> : null}
  </>;
}
