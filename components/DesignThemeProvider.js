"use client";

import { useEffect } from "react";
import { supabase } from "../lib/supabase";

const fallback = {
  bg: "#070c0a",
  surface: "#101a15",
  green: "#16c784",
  gold: "#e0bd68",
  text: "#f5f8f6",
  muted: "#a4b2aa",
  border: "rgba(125, 165, 143, .22)",
};

export default function DesignThemeProvider({ children }) {
  useEffect(() => {
    let active = true;
    supabase.rpc("get_dz_design_settings").then(({ data, error }) => {
      if (!active || error || !data?.[0]) return;
      const root = document.documentElement;
      for (const key of Object.keys(fallback)) {
        const value = data[0][key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
          root.style.setProperty("--" + key, value);
        }
      }
    });
    return () => { active = false; };
  }, []);

  return children;
}
