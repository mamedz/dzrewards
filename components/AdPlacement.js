"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const fallback = {
  placement_key:"home_mid",label:"إعلان",network_type:"adsense",
  publisher_id:"ca-pub-6248505352568833",ad_slot:"3629860337",device_target:"all"
};

export default function AdPlacement({ placementKey="home_mid", allowAdSense=true }){
  const [placement,setPlacement]=useState(null);
  const [mobile,setMobile]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 767px)");
    const update=()=>setMobile(media.matches);
    update();
    media.addEventListener?.("change",update);
    return()=>media.removeEventListener?.("change",update);
  },[]);
  useEffect(()=>{
    let active=true;
    supabase.rpc("get_active_dz_ad_placements").then(({data,error})=>{
      if(!active)return;
      const found=!error&&Array.isArray(data)?data.find(x=>x.placement_key===placementKey):null;
      setPlacement(found||(error&&placementKey==="home_mid"?fallback:null));
    }).catch(()=>{if(active&&placementKey==="home_mid")setPlacement(fallback);});
    return()=>{active=false;};
  },[placementKey]);
  useEffect(()=>{
    if(!placement||placement.network_type!=="adsense"||!allowAdSense)return;
    if(placement.device_target==="mobile"&&!mobile)return;
    if(placement.device_target==="desktop"&&mobile)return;
    try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}
    catch(error){console.warn("Ad unit is not ready yet.",error);}
  },[placement,mobile,allowAdSense]);
  if(!placement||(!allowAdSense&&placement.network_type==="adsense")||(placement.device_target==="mobile"&&!mobile)||(placement.device_target==="desktop"&&mobile))return null;
  return <section className="home-ad-section" aria-label="إعلان">
    <div className="container">
      <div className="home-ad-label">{placement.label||"إعلان"}</div>
      {placement.network_type==="adsense"?<ins
        className="adsbygoogle home-adsense-unit"
        style={{display:"block"}}
        data-ad-client={placement.publisher_id}
        data-ad-slot={placement.ad_slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />:<iframe
        title={placement.label||"إعلان"}
        src={placement.iframe_url}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-forms allow-popups"
        style={{display:"block",width:"100%",minHeight:120,border:0,borderRadius:12,background:"transparent"}}
      />}
    </div>
  </section>;
}
