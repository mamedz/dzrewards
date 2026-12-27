import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publicKey = process.env.OFFERWALLME_PUBLIC_KEY;
  const privateSecret = process.env.OFFERWALLME_SECRET_KEY;

  if (!supabaseUrl || !anonKey || !publicKey || !privateSecret) {
    console.error("Offerwall.me signed-link environment is not configured.");
    return NextResponse.json({ error: "خدمة Offerwall.me غير مهيأة حالياً." }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return NextResponse.json({ error: "انتهت جلسة الدخول. سجّل الدخول مجدداً." }, { status: 401 });
  }

  const userId = String(data.user.id);
  const expires = String(Math.floor(Date.now() / 1000) + 3600);
  const message = ["offerwall-user-v1", publicKey, userId, expires].join("\n");
  const signature = createHmac("sha256", privateSecret).update(message, "utf8").digest("hex");
  const wallUrl = new URL(`https://offerwall.me/offerwall/${encodeURIComponent(publicKey)}/${encodeURIComponent(userId)}`);
  wallUrl.searchParams.set("identityExpires", expires);
  wallUrl.searchParams.set("identitySignature", signature);

  return NextResponse.json({ url: wallUrl.toString() }, {
    headers: { "Cache-Control": "no-store, private" }
  });
}
