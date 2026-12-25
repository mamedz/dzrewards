"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BAIT_CLASSES = ["adsbox", "ad-banner", "ad-placement", "ad-unit", "advertisement", "adsbygoogle", "ad-container", "ad-slot", "google-ad"];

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
    setChecking(true);

    // Do not force display/visibility: extensions must be able to hide these bait elements.
    const baits = BAIT_CLASSES.map((className) => {
      const element = document.createElement("div");
      element.className = className;
      element.setAttribute("aria-hidden", "true");
      element.textContent = "ad";
      Object.assign(element.style, {
        position: "absolute",
        left: "0",
        top: "0",
        width: "12px",
        height: "12px",
        overflow: "hidden",
        clipPath: "inset(50%)",
        pointerEvents: "none",
      });
      document.body.appendChild(element);
      return element;
    });

    const timer = window.setTimeout(() => {
      if (!active) return;
      const detected = baits.some((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
      });
      setBlocked(detected);
      setChecking(false);
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(timer);
      baits.forEach((element) => element.remove());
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
          اكتشفنا أن مانع الإعلانات مفعّل وقد يمنع تحميل العروض وتتبع إكمالها.
          عطّله لهذا الموقع أو أضف <strong dir="ltr">affro.store</strong> إلى المواقع المسموح بها،
          ثم أعد الفحص.
        </p>
        <button type="button" className="adblock-retry" onClick={checkAgain}>أعد الفحص</button>
        <small>بعد تعطيل المانع، اضغط «أعد الفحص» لإعادة التحقق دون تسجيل الخروج.</small>
      </section>
    </div>
  );
}
