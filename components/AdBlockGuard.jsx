"use client";

import { useCallback, useEffect, useState } from "react";

const BAIT_SELECTORS = ["adsbox", "ad-banner", "ad-placement", "ad-unit", "advertisement", "adsbygoogle"];

export default function AdBlockGuard() {
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const checkAgain = useCallback(() => {
    setBlocked(false);
    setChecking(true);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const baits = BAIT_SELECTORS.map((name) => {
      const element = document.createElement("div");
      element.className = name;
      element.setAttribute("aria-hidden", "true");
      element.textContent = " ";
      document.body.appendChild(element);
      return element;
    });

    const timer = window.setTimeout(() => {
      if (!active) return;
      const detected = baits.some((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display === "none" || style.visibility === "hidden" ||
          Number(style.opacity) === 0 || rect.width === 0 || rect.height === 0 ||
          element.offsetParent === null;
      });
      setBlocked(detected);
      setChecking(false);
    }, 900);

    return () => {
      active = false;
      window.clearTimeout(timer);
      baits.forEach((element) => element.remove());
    };
  }, [attempt]);

  if (checking || !blocked) return null;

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
        <small>إذا كنت قد عطّلت المانع بالفعل، أعد تحميل الصفحة ثم اضغط «أعد الفحص».</small>
      </section>
    </div>
  );
}
