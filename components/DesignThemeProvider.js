"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "../lib/supabase";

const keys = ["bg","surface","green","gold"];

export default function DesignThemeProvider({ children }) {
  const pathname = usePathname();
  useEffect(() => {
    let active = true;
    const root = document.documentElement;
    keys.forEach(key => root.style.removeProperty("--page-" + key));
    supabase.rpc("get_dz_page_layout_settings").then(({ data, error }) => {
      if (!active || error) return;
      const config = data?.pages?.[pathname];
      if (!config) return;
      keys.forEach(key => {
        const value = config[key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
          root.style.setProperty("--page-" + key, value);
        }
      });
    });
    return () => { active = false; };
  }, [pathname]);

  return children;
}
