"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BAIT_CLASSES = [
  "adsbox", "ad-banner", "ad-placement", "ad-unit", "advertisement",
  "adsbygoogle", "ad-container", "ad-slot", "google-ad", "ad-zone"
];

const ADSENSE_PROBE_URL =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833";

export default function AdBlockGuard() {
  const [userId, setUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const checkAgain = useCallback(() => {
    setBlocked(false);
    setChecking(true);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error("AdBlockGuard session check:", error.message);
      setUserId(data?.session?.user?.id || null);
      setAuthReady(true);
    }).catch((error) => {
      if (!active) return;
      console.error("AdBlockGuard session check failed:", error);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user?.id || null);
      setAuthReady(true);
      setBlocked(false);
      setChecking(false);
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
    let scriptLoaded = false;
    let scriptFailed = false;
    setChecking(true);

    // Cosmetic-filter bait: do not force display/visibility, so blockers can hide it.
    const baits = BAIT_CLASSES.map((className) => {
      const element = document.createElement("div");
      element.className = className;
      element.setAttribute("aria-hidden", "true");
      element.textContent = "advertisement";
      Object.assign(element.style, {
        position: "absolute",
        left: "-10000px",
        top: "0",
        width: "20px",
        height: "20px",
        overflow: "hidden",
        pointerEvents: "none",
      });
      document.body.appendChild(element);
      return element;
    });

    // Network probe: catches blockers that block the actual AdSense host but leave bait visible.
    const probe = document.createElement("script");
    probe.async = true;
    probe.src = ADSENSE_PROBE_URL;
    probe.dataset.dzAdblockProbe = "true";
    probe.onload = () => { scriptLoaded = true; finishIfReady(); };
    probe.onerror = () => { scriptFailed = true; finishIfReady(); };
    document.head.appendChild(probe);

    const finishIfReady = () => {
      if (!active || finished || (!scriptLoaded && !scriptFailed)) return;
      finished = true;
      const baitHidden = baits.some((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
      });
      // A failed probe while online is a strong signal; offline/network state alone is not.
      setBlocked(baitHidden || (scriptFailed && navigator.onLine));
      setChecking(false);
    };

    const timer = window.setTimeout(() => {
      if (!active || finished) return;
      finished = true;
      const baitHidden = baits.some((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
      });
      // If the probe never responds, avoid falsely accusing the user of blocking ads.
      setBlocked(baitHidden);
      setChecking(false);
    }, 5000);

    return () => {
      active = false;
      window.clearTimeout(timer);
      baits.forEach((element) => element.remove());
      probe.remove();
    };
  }, [authReady, userId, attempt]);

  if (!authReady || !userId || checking || !blocked) return null;
  return (
    <div className="adblock-gate" role="alertdialog" aria-modal="true" aria-labelledby="adblock-title">
      <section className="adblock-card">
        <div className="adblock-icon" aria-hidden="true">▣</div>
        <span className="adblock-eyebrow">DZ REWARDS</span>
        <h2 id="adblock-title">يرجى تعطيل مانع الإعلانات</h2>
        <p>
          اكتشفنا أن مانع الإعلانات مفعّل وقد يمنع تحميل الإعلانات والعروض وتتبع إكمالها.
          عطّله لهذا الموقع أو أضف <strong dir="ltr">affro.store</strong> إلى المواقع المسموح بها،
          ثم أعد الفحص.
        </p>
        <button type="button" className="adblock-retry" onClick={checkAgain}>أعد الفحص</button>
        <small>بعد تعطيل المانع، اضغط «أعد الفحص» لإعادة التحقق دون تسجيل الخروج.</small>
      </section>
    </div>
  );
}
