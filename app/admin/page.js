"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const OWNER_ID = "759cc57e-4808-4513-9bbe-7d3772cd03a3";

export default function AdminRouteRedirect() {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (!data?.user) { router.replace("/login"); return; }
      if (data.user.id === OWNER_ID) { router.replace("/admin/owner"); return; }
      router.replace("/dashboard");
    })();
    return () => { active = false; };
  }, [router]);
  return <main className="container" style={{ minHeight: "60vh", paddingTop: 40 }}>جارٍ فتح مركز تحكم المالك...</main>;
}
