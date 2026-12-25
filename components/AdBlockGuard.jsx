"use client";

import { useCallback, useEffect, useState } from "react";

const ADSENSE_SRC = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833";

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
    let settled = false;
    let timeoutId;

    const bait = document.createElement("div");
    bait.className = "adsbox ad-banner ad-unit";
    bait.setAttribute("aria-hidden", "true");
    bait.textContent = " ";
    document.body.appendChild(bait);

    const finish = (isBlocked) => {
      if (!active || settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      const baitBlocked = bait.offsetHeight === 0 || getComputedStyle(bait).display === "none";
      setBlocked(Boolean(isBlocked || baitBlocked));
      setChecking(false);
    };

    const script = document.createElement("script");
    script.async = true;
    script.src = ADSENSE_SRC;
    script.crossOrigin = "anonymous";
    script.onload = () => window.setTimeout(() => finish(false), 250);
    script.onerror = () => finish(true);
    document.head.appendChild(script);

    timeoutId = window.setTimeout(() => finish(true), 7000);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      bait.remove();
      // Keep the AdSense script in the document; it is shared by the whole site.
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
          يعتمد استمرار DZ Rewards على الإعلانات للمساعدة في تمويل المكافآت.
          لاحظنا أن مانع الإعلانات يمنع تحميلها. عطّله لهذا الموقع أو أضف
          <strong dir="ltr"> affro.store </strong>
          إلى قائمة المواقع المسموح بها، ثم أعد الفحص.
        </p>
        <button type="button" className="adblock-retry" onClick={checkAgain}>
          أعد الفحص
        </button>
        <small>إذا لم تستخدم مانع إعلانات، تحقق من إعدادات الحماية أو DNS في المتصفح ثم أعد المحاولة.</small>
      </section>
    </div>
  );
}
