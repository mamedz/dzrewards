import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const secret = process.env.OFFERWALLME_SECRET_KEY;
  const publicKey = process.env.OFFERWALLME_PUBLIC_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !publicKey || !supabaseUrl || !serviceRoleKey) {
    return new NextResponse("الخدمة غير مهيأة.", { status: 503 });
  }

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

  const clickMessage = [userId, offerId, expiresText, target.toString()].join("\n");
  const expectedClickSignature = createHmac("sha256", secret).update(clickMessage, "utf8").digest();
  const suppliedClickSignature = Buffer.from(signature, "hex");
  if (expectedClickSignature.length !== suppliedClickSignature.length ||
      !timingSafeEqual(expectedClickSignature, suppliedClickSignature)) {
    return new NextResponse("توقيع رابط العرض غير صالح.", { status: 403 });
  }

  // Offerwall.me requires the signed user identity on the actual offer-start URL,
  // not only on the server-side feed request.
  const identityExpires = String(now + 3600);
  const identityMessage = ["offerwall-user-v1", publicKey, userId, identityExpires].join("\n");
  const identitySignature = createHmac("sha256", secret).update(identityMessage, "utf8").digest("hex");
  target.searchParams.set("identityExpires", identityExpires);
  target.searchParams.set("identitySignature", identitySignature);

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.from("offer_completion_tracking").insert({
    user_id: userId, provider: "me", offer_id: offerId,
    offer_name: offerName, status: "pending", points: 0
  });
  if (error) console.error("Offerwall.me start tracking failed:", error.message);
  return NextResponse.redirect(target, 302);
}
