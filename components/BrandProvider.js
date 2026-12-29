"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BrandContext = createContext({
  brand: { site_name: "DZ Rewards", logo_url: "/brand/dz-rewards-horizontal.svg", icon_url: "/brand/dz-rewards-logo.svg" },
  refreshBrand: async () => {},
});

export function BrandProvider({ children }) {
  const [brand, setBrand] = useState({
    site_name: "DZ Rewards",
    logo_url: "/brand/dz-rewards-horizontal.svg",
    icon_url: "/brand/dz-rewards-logo.svg",
  });

  async function refreshBrand() {
    const { data, error } = await supabase.rpc("get_dz_brand_settings");
    if (!error && data?.[0]) setBrand(data[0]);
  }

  useEffect(() => { refreshBrand(); }, []);

  useEffect(() => {
    const icon = brand.icon_url || "/brand/dz-rewards-logo.svg";
    for (const rel of ["icon", "shortcut icon", "apple-touch-icon"]) {
      let node = document.querySelector(`link[rel="${rel}"]`);
      if (!node) {
        node = document.createElement("link");
        node.rel = rel;
        document.head.appendChild(node);
      }
      node.href = icon;
    }
  }, [brand.icon_url]);

  return <BrandContext.Provider value={{ brand, refreshBrand }}>{children}</BrandContext.Provider>;
}

export function useBrand() {
  return useContext(BrandContext);
}

export function BrandLogo({ className = "", alt, compact = false, style }) {
  const { brand } = useBrand();
  return <img className={className} style={style} src={compact ? (brand.icon_url || "/brand/dz-rewards-logo.svg") : (brand.logo_url || "/brand/dz-rewards-horizontal.svg")} alt={alt || brand.site_name || "DZ Rewards"} />;
}
