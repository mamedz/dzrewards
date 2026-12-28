import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const secret = process.env.OFFERWALLME_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !supabaseUrl || !serviceRoleKey) return new NextResponse("الخدمة غير مهيأة.", { status: 503 });

  const params = new URL(request.url).searchParams;
  const userId = params.get("u") || "";
  const offerId = params.get("o") || "";
  const offerName = params.get("n") || "";
  const expiresText = params.get("e") || "";
  const targetText = params.get("d") || "";
  const signature = params.get("s") || "";
  const expires = Number(expiresText);
  const now = Math.floor(Date.now() / 1000);
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !offerId || offerId.length > 160 || !offerName.trim() || offerName.length > 180 ||
      !/^\d{10}$/.test(expiresText) || expires < now || expires > now + 600 ||
      !targetText || targetText.length > 6000 || !/^[a-f0-9]{64}$/i.test(signature)) {
    return new NextResponse("رابط العرض غير صالح أو انتهت صلاحيته.", { status: 403 });
  }
  let target;
  try { target = new URL(targetText); } catch { return new NextResponse("رابط العرض غير صالح.", { status: 403 }); }
  if (target.protocol !== "https:" || !["offerwall.me", "www.offerwall.me"].includes(target.hostname)) {
    return new NextResponse("وجهة العرض غير موثوقة.", { status: 403 });
  }
  const message = [userId, offerId, expiresText, target.toString()].join("\n");
  const expected = createHmac("sha256", secret).update(message).digest();
  const supplied = Buffer.from(signature, "hex");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new NextResponse("توقيع رابط العرض غير صالح.", { status: 403 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.from("offer_completion_tracking").insert({
    user_id: userId, provider: "me", offer_id: offerId,
    offer_name: offerName, status: "pending", points: 0
  });
  if (error) console.error("Offerwall.me start tracking failed:", error.message);
  return NextResponse.redirect(target, 302);
}
