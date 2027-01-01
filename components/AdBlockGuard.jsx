"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "../lib/supabase";

const BAIT_CLASSES = ["adsbox","ad-banner","ad-placement","ad-unit","advertisement","adsbygoogle","ad-container","ad-slot","google-ad","ad-zone"];
const ADSENSE_PROBE_URL = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833";

async function probeAdNetwork() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    // A no-cors fetch checks whether the ad host is reachable without executing
    // another copy of AdSense or inserting a second ad script into the page.
    await fetch(ADSENSE_PROBE_URL, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return "reachable";
  } catch {
    return "failed";
  } finally {
    window.clearTimeout(timeout);
  }
}

export default function AdBlockGuard() {
  const pathname = usePathname();
  const isOffersPage = pathname === "/offers" || pathname === "/offers/";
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
    if(!isOffersPage||!authReady||!userId){setBlocked(false);setChecking(false);return;}
    let active=true;
    setChecking(true);
    const baits=BAIT_CLASSES.map(className=>{
      const el=document.createElement("div");
      el.className=className;el.setAttribute("aria-hidden","true");el.textContent="advertisement";
      Object.assign(el.style,{position:"fixed",left:"-10000px",top:"0",width:"20px",height:"20px",overflow:"hidden",pointerEvents:"none"});
      document.body.appendChild(el);return el;
    });

    const inspectBaits=()=>baits.some(el=>{
      const s=getComputedStyle(el),r=el.getBoundingClientRect();
      return s.display==="none"||s.visibility==="hidden"||Number(s.opacity)===0||r.width===0||r.height===0;
    });

    const existingScript=document.querySelector('script[src*="pagead/js/adsbygoogle.js"]');
    let finished=false;
    const finish=(networkResult)=>{
      if(!active||finished)return;
      finished=true;
      const baitHidden=inspectBaits();
      // A network failure counts only while the browser reports an online state.
      // If the request times out or the device is offline, do not accuse the user.
      const networkBlocked=networkResult==="failed"&&navigator.onLine;
      setBlocked(baitHidden||networkBlocked);
      setChecking(false);
    };

    const timer=window.setTimeout(()=>finish("unknown"),5500);
    // Do not inject/execute a duplicate AdSense script. A lightweight no-cors
    // request independently tests whether the ad network is being filtered.
    probeAdNetwork().then(result=>finish(result));
    // Existing AdSense script may already have failed before this component mounted.
    if(existingScript?.dataset.dzLoadState==="blocked")finish("failed");

    return ()=>{
      active=false;
      window.clearTimeout(timer);
      baits.forEach(el=>el.remove());
    };
  },[isOffersPage,authReady,userId,attempt]);

  if(!isOffersPage||!authReady||!userId||checking||!blocked)return null;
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
