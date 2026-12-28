"use client";

import { useEffect, useRef } from "react";

const PUBLISHER_KEY = "d4c4f0cb943c16aee34b3cbb";

export default function OfferwallBanner({ size = "adaptive", className = "" }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    // Each placement owns one script node; cleanup prevents duplicates on route changes.
    host.replaceChildren();
    const script = document.createElement("script");
    const sizeParam = size === "adaptive" ? "" : `&s=${encodeURIComponent(size)}`;
    script.src = `https://www.offerwallapi.com/ads/banner.js?k=${PUBLISHER_KEY}${sizeParam}`;
    script.async = true;
    script.dataset.offerwallBanner = size;
    host.appendChild(script);

    return () => {
      script.remove();
      host.replaceChildren();
    };
  }, [size]);

  return (
    <div
      ref={hostRef}
      className={`offerwall-banner-slot offerwall-banner-${size} ${className}`.trim()}
      data-ad-provider="offerwallapi"
      data-ad-size={size}
      aria-label="إعلان"
    />
  );
}
