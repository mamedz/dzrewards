"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BAIT_CLASSES = [
  "adsbox", "ad-banner", "ad_banner", "ad-placement", "ad-unit",
  "advertisement", "adsbygoogle", "ad-container", "ad-slot",
  "google-ad", "pub_300x250", "text-ad", "sponsor"
];

export default function AdBlockGuard() {
  const [userId, setUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [warning, setWarning] = useState("");
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const checkAgain = useCallback(() => {
    setBlocked(false);
    setWarning("");
    setChecking(true);
    setAttempt(value => value + 1);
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
    let timeoutId;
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

    const finish = (detected, message = "") => {
      if (!active || finished) return;
      finished = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      setBlocked(Boolean(detected));
      setWarning(message);
      setChecking(false);
      probe.remove();
      baits.forEach(element => element.remove());
    };

    const hasHiddenBait = () => baits.some(element => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display === "none" || style.visibility === "hidden" ||
        Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0;
    });

    // Check both cosmetic filtering (bait elements) and network filtering
    // against the same AdSense script used by the site.
    const probe = document.createElement("script");
    probe.async = true;
    probe.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833";
    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      finish(hasHiddenBait());
    };
    probe.onerror = () => {
      const hidden = hasHiddenBait();
      finish(hidden, hidden ? "" : "تعذّر تحميل ملف الإعلانات. قد يكون السبب مانع إعلانات أو مشكلة في الاتصال؛ تحقق من الإنترنت ثم أعد الفحص.");
    };
    document.head.appendChild(probe);

    timeoutId = window.setTimeout(() => {
      const hidden = hasHiddenBait();
      finish(hidden, hidden ? "" : "لم نتمكن من تأكيد حالة مورد الإعلانات. قد يكون الاتصال بطيئاً؛ أعد الفحص بعد التحقق من الإنترنت.");
    }, 6000);

    return () => {
      active = false;
      if (timeoutId) window.clearTimeout(timeoutId);
      probe.onload = null;
      probe.onerror = null;
      probe.remove();
      baits.forEach(element => element.remove());
    };
  }, [authReady, userId, attempt]);

  if (!authReady || !userId || checking || (!blocked && !warning)) return null;

  return (
    <section className="offers-adblock-notice" role="alert" aria-live="assertive">
      <div className="adblock-icon" aria-hidden="true">▣</div>
      <div className="offers-adblock-copy">
        <strong>{blocked ? "يبدو أن مانع الإعلانات يحجب عناصر الصفحة" : "تعذّر التحقق من تحميل الإعلانات"}</strong>
        <p>{blocked ? <>عطّل مانع الإعلانات لهذا الموقع أو أضف <b dir="ltr">affro.store</b> إلى المواقع المسموح بها.</> : warning}</p>
        <small>فشل تحميل ملف الإعلانات وحده لا يثبت وجود مانع إعلانات؛ قد تكون المشكلة من الاتصال.</small>
      </div>
      <button type="button" className="adblock-retry" onClick={checkAgain}>إعادة الفحص</button>
    </section>
  );
}
