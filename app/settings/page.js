"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SettingsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/profile"); }, [router]);
  return <main className="container page-shell"><p>جارٍ تحويلك إلى إدارة الحساب...</p></main>;
}
