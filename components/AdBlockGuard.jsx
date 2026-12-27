"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, isPreviewAuthDisabled } from "../lib/supabase";

const BAIT_CLASSES = [
  "adsbox", "ad-banner", "ad_banner", "ad-placement", "ad-unit",
  "advertisement", "adsbygoogle", "ad-container", "ad-slot",
  "google-ad", "pub_300x250", "text-ad", "sponsor"
];

export default function AdBlockGuard() {
  const [userId, setUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const checkAgain = useCallback(() => {
    setBlocked(false);
    setChecking(true);
    setAttempt(value => value + 1);
  }, []);

  useEffect(() => {
    if (isPreviewAuthDisabled) { setAuthReady(true); setUserId(null); return; }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error("AdBlockGuard session check:", error.message);
      setUserId(data?.session?.user?.id || null);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user?.id || null);
      setAuthReady(true);
      setBlocked(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !userId) {
      setBlocked(false);
      setChecking(false);
      return;
    }

    let active = true;
    let finished = false;
    setChecking(true);

    const baits = BAIT_CLASSES.map(className => {
      const element = document.createElement("div");
      element.className = className;
      element.setAttribute("aria-hidden", "true");
      element.textContent = "Advertisement";
      Object.assign(element.style, {
        position: "absolute", left: "-10000px", top: "0",
        width: "10px", height: "10px", overflow: "hidden",
        pointerEvents: "none"
      });
      document.body.appendChild(element);
      return element;
    });

    const finish = detected => {
      if (!active || finished) return;
      finished = true;
      setBlocked(Boolean(detected));
      setChecking(false);
      probe.remove();
      baits.forEach(element => element.remove());
    };

    // Check both cosmetic filtering (bait elements) and network filtering
    // against the same AdSense script used by the site.
    const probe = document.createElement("script");
    probe.async = true;
    probe.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833";
    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      const hidden = baits.some(element => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
      });
      finish(hidden);
    };
    probe.onerror = () => finish(true);
    document.head.appendChild(probe);

    const timeout = window.setTimeout(() => {
      const hidden = baits.some(element => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
      });
      finish(hidden);
    }, 6000);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      probe.onload = null;
      probe.onerror = null;
      probe.remove();
      baits.forEach(element => element.remove());
    };
  }, [authReady, userId, attempt]);

  if (!authReady || !userId || checking || !blocked) return null;

  return (
    <section className="offers-adblock-notice" role="alert" aria-live="assertive">
      <div className="adblock-icon" aria-hidden="true">▣</div>
      <div className="offers-adblock-copy">
        <strong>يرجى تعطيل مانع الإعلانات لعرض المهام</strong>
        <p>تعذّر تحميل مورد الإعلانات أو تم إخفاء عناصره. عطّل مانع الإعلانات لهذا الموقع أو أضف <b dir="ltr">affro.store</b> إلى المواقع المسموح بها.</p>
        <small>إذا لم تستخدم مانع إعلانات، جرّب إعادة الفحص بعد التأكد من اتصال الإنترنت.</small>
      </div>
      <button type="button" className="adblock-retry" onClick={checkAgain}>إعادة الفحص</button>
    </section>
  );
}
