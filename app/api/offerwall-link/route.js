import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || supabaseUrl.includes("preview.invalid")) {
    return NextResponse.json({ error: "العروض غير مفعّلة في المعاينة التجريبية." }, { status: 503 });
  }
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secretKey = process.env.OFFERWALL_SECRET_KEY;

  if (!supabaseUrl || !anonKey || !publicKey || !secretKey) {
    return NextResponse.json(
      { error: "Offerwall link service is not configured" },
      { status: 503 }
    );
  }

  if (!/^[a-f0-9]{32}$/i.test(publicKey)) {
    return NextResponse.json({ error: "Invalid Offerwall public key configuration" }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  }

  // Sign the canonical sorted query string required by Offerwall.GG.
  const params = new URLSearchParams({ appId: publicKey, userId: data.user.id });
  params.sort();
  const signature = createHmac("sha256", secretKey)
    .update(params.toString(), "utf8")
    .digest("hex");

  const wallUrl = new URL(`https://offerwall.gg/wall/${publicKey}`);
  wallUrl.searchParams.set("userId", data.user.id);
  wallUrl.searchParams.set("signature", signature);

  return NextResponse.json({ wallUrl: wallUrl.toString() }, {
    headers: { "Cache-Control": "no-store" }
  });
}
