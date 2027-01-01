"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

const ADSTERRA_UNITS = {
  adsterra_home: {
    desktop: { key: "87b3eea6ca299540905344ed8d501c30", width: 728, height: 90 },
    mobile: { key: "284477f94fea90510e5c7610eee7f166", width: 320, height: 50 }
  },
  adsterra_square: {
    all: { key: "5b5409a165957fd0ac0246b0dc054a91", width: 300, height: 250 }
  }
};

const fallback = {
  placement_key: "home_mid", label: "إعلان", network_type: "adsense",
  publisher_id: "ca-pub-6248505352568833", ad_slot: "3629860337", device_target: "all"
};

function AdsterraFrame({ unit, label }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    // Run the publisher's supplied tag in the page context, as intended by its embed code.
    // The previous sandboxed srcDoc iframe prevented the ad tag from initializing correctly.
    container.replaceChildren();
    window.atOptions = {
      key: unit.key,
      format: "iframe",
      height: unit.height,
      width: unit.width,
      params: {}
    };

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = false;
    script.dataset.cfasync = "false";
    script.src = `https://bauval.org/22/${unit.key}`;
    container.appendChild(script);

    return () => {
      container.replaceChildren();
      if (window.atOptions?.key === unit.key) {
        try { delete window.atOptions; } catch { window.atOptions = undefined; }
      }
    };
  }, [unit.key, unit.width, unit.height]);

  return <div
    ref={containerRef}
    role="region"
    aria-label={label || "إعلان"}
    style={{ width: "100%", maxWidth: unit.width, height: unit.height, minHeight: unit.height, margin: "0 auto", overflow: "hidden", display: "flex", justifyContent: "center", alignItems: "center" }}
  />;
}

export default function AdPlacement({ placementKey = "home_mid", allowAdSense = true }) {
  const [placement, setPlacement] = useState(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc("get_active_dz_ad_placements").then(({ data, error }) => {
      if (!active) return;
      const found = !error && Array.isArray(data) ? data.find(x => x.placement_key === placementKey) : null;
      setPlacement(found || (error && placementKey === "home_mid" ? fallback : null));
    }).catch(() => { if (active && placementKey === "home_mid") setPlacement(fallback); });
    return () => { active = false; };
  }, [placementKey]);

  useEffect(() => {
    if (!placement || placement.network_type !== "adsense" || !allowAdSense) return;
    if (placement.device_target === "mobile" && !mobile) return;
    if (placement.device_target === "desktop" && mobile) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
    catch (error) { console.warn("Ad unit is not ready yet.", error); }
  }, [placement, mobile, allowAdSense]);

  const adsterraConfig = ADSTERRA_UNITS[placementKey];
  if (adsterraConfig) {
    const unit = adsterraConfig.all || (mobile ? adsterraConfig.mobile : adsterraConfig.desktop);
    if (!unit) return null;
    return <section className="home-ad-section dz-adsterra-section" aria-label="إعلان" style={{ padding: "10px 0 18px" }}>
      <div className="container" style={{ minHeight: 0, height: "auto", padding: "10px 12px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, overflow: "hidden" }}>
        <div className="home-ad-label" style={{ margin: 0, lineHeight: 1.4 }}>إعلان</div>
        <div style={{ width: "100%", height: unit.height, minHeight: unit.height, maxHeight: unit.height, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flex: "0 0 auto" }}>
          <AdsterraFrame unit={unit} label="إعلان DZ Rewards" />
        </div>
      </div>
    </section>;
  }

  if (!placement || (!allowAdSense && placement.network_type === "adsense") || (placement.device_target === "mobile" && !mobile) || (placement.device_target === "desktop" && mobile)) return null;
  return <section className="home-ad-section" aria-label="إعلان">
    <div className="container">
      <div className="home-ad-label">{placement.label || "إعلان"}</div>
      {placement.network_type === "adsense" ? <ins
        className="adsbygoogle home-adsense-unit"
        style={{ display: "block" }}
        data-ad-client={placement.publisher_id}
        data-ad-slot={placement.ad_slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      /> : <iframe
        title={placement.label || "إعلان"}
        src={placement.iframe_url}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-forms allow-popups"
        style={{ display: "block", width: "100%", minHeight: 120, border: 0, borderRadius: 12, background: "transparent" }}
      />}
    </div>
  </section>;
}
