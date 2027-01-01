"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const BAIT_CLASSES = ["adsbox","ad-banner","ad-placement","ad-unit","advertisement","adsbygoogle","ad-container","ad-slot","google-ad","ad-zone"];

function isAdScriptBlocked() {
  const scripts = [...document.querySelectorAll('script[src*="pagead/js/adsbygoogle.js"]')];
  if (!scripts.length) return null;
  return scripts.some((script) => {
    if (script.dataset.dzLoadState === "loaded") return false;
    if (script.dataset.dzLoadState === "blocked") return true;
    return script.readyState === "complete" && !window.adsbygoogle;
  });
}

export default function AdBlockGuard() {
  const [userId,setUserId] = useState(null);
  const [authReady,setAuthReady] = useState(false);
  const [blocked,setBlocked] = useState(false);
  const [checking,setChecking] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const checkAgain = useCallback(()=>{setBlocked(false);setChecking(true);setAttempt(v=>v+1);},[]);

  useEffect(()=>{
    let active=true;
    supabase.auth.getSession().then(({data})=>{if(active){setUserId(data?.session?.user?.id||null);setAuthReady(true);}}).catch(()=>{if(active)setAuthReady(true);});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(!active)return;setUserId(session?.user?.id||null);setAuthReady(true);setBlocked(false);});
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);

  useEffect(()=>{
    if(!authReady||!userId){setBlocked(false);setChecking(false);return;}
    let active=true;
    setChecking(true);
    const baits=BAIT_CLASSES.map(className=>{
      const el=document.createElement("div");
      el.className=className;el.setAttribute("aria-hidden","true");el.textContent="advertisement";
      Object.assign(el.style,{position:"fixed",left:"-10000px",top:"0",width:"20px",height:"20px",overflow:"hidden",pointerEvents:"none"});
      document.body.appendChild(el);return el;
    });
    const check=()=>{
      if(!active)return;
      const baitHidden=baits.some(el=>{
        const s=getComputedStyle(el),r=el.getBoundingClientRect();
        return s.display==="none"||s.visibility==="hidden"||Number(s.opacity)===0||r.width===0||r.height===0;
      });
      const scriptBlocked=isAdScriptBlocked();
      // Only block when a cosmetic filter or a positively failed ad script is observed.
      setBlocked(baitHidden||scriptBlocked===true);
      setChecking(false);
    };
    const script=document.querySelector('script[src*="pagead/js/adsbygoogle.js"]');
    const onLoad=()=>{if(script)script.dataset.dzLoadState="loaded";check();};
    const onError=()=>{if(script)script.dataset.dzLoadState="blocked";check();};
    script?.addEventListener("load",onLoad);
    script?.addEventListener("error",onError);
    const timer=window.setTimeout(check,1800);
    return ()=>{active=false;window.clearTimeout(timer);script?.removeEventListener("load",onLoad);script?.removeEventListener("error",onError);baits.forEach(el=>el.remove());};
  },[authReady,userId,attempt]);

  if(!authReady||!userId||checking||!blocked)return null;
  return <div className="adblock-gate" role="alertdialog" aria-modal="true" aria-labelledby="adblock-title">
    <section className="adblock-card">
      <div className="adblock-icon" aria-hidden="true">▣</div>
      <span className="adblock-eyebrow">DZ REWARDS</span>
      <h2 id="adblock-title">يرجى تعطيل مانع الإعلانات</h2>
      <p>اكتشفنا أن مانع الإعلانات قد يمنع تحميل الإعلانات والعروض وتتبع إكمالها. عطّله لهذا الموقع أو أضف <strong dir="ltr">dzrewards.com</strong> إلى المواقع المسموح بها، ثم أعد الفحص.</p>
      <button type="button" className="adblock-retry" onClick={checkAgain}>أعد الفحص</button>
      <small>بعد تعطيل المانع، اضغط «أعد الفحص» لإعادة التحقق.</small>
    </section>
  </div>;
}
