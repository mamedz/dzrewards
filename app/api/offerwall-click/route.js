import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secretKey = process.env.OFFERWALL_SECRET_KEY;
  if (!publicKey || !secretKey) return new NextResponse("خدمة العروض غير مهيأة حالياً.", { status: 503 });
  const url = new URL(request.url);
  const offerId = url.searchParams.get("offerId") || "";
  const expiresText = url.searchParams.get("expires") || "";
  const userToken = url.searchParams.get("user") || "";
  const signature = url.searchParams.get("signature") || "";
  const expires = Number(expiresText);
  const now = Math.floor(Date.now() / 1000);
  if (!/^\d{1,12}$/.test(offerId) || !Number.isSafeInteger(Number(offerId)) || !/^\d{10}$/.test(expiresText) || !Number.isSafeInteger(expires) || expires < now || expires > now + 600 || !/^[A-Za-z0-9_-]{8,128}$/.test(userToken) || !/^[a-f0-9]{64}$/i.test(signature)) {
    return new NextResponse("رابط العرض غير صالح أو انتهت صلاحيته. حدّث صفحة العروض.", { status: 403 });
  }
  let userId;
  try { userId = Buffer.from(userToken, "base64url").toString("utf8"); } catch { return new NextResponse("رابط العرض غير صالح.", { status: 403 }); }
  if (!userId || userId.length > 128 || Buffer.from(userId).toString("base64url") !== userToken) return new NextResponse("رابط العرض غير صالح.", { status: 403 });
  const expected = createHmac("sha256", secretKey).update(userToken + ":" + offerId + ":" + expires).digest();
  const supplied = Buffer.from(signature, "hex");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return new NextResponse("رابط العرض غير صالح أو تم تعديله.", { status: 403 });
  try {
    const offersUrl = new URL("https://offerwall.gg/api/v1/offers");
    offersUrl.searchParams.set("appId", publicKey);
    offersUrl.searchParams.set("userId", userId);
    offersUrl.searchParams.set("limit", "50");
    offersUrl.searchParams.set("page", "1");
    // Re-resolve the offer for the same user and visitor device before redirect.
    // Prefer Cloudflare's visitor IP; retain Netlify compatibility for the existing deployment.
    const clientIp = request.headers.get("cf-connecting-ip")?.trim() || request.headers.get("x-nf-client-connection-ip")?.trim();
    const userAgent = request.headers.get("user-agent")?.trim();
    if (clientIp) offersUrl.searchParams.set("ip", clientIp);
    if (userAgent) offersUrl.searchParams.set("userAgent", userAgent.slice(0, 512));
    const response = await fetch(offersUrl, { headers: { "X-Api-Key": secretKey, Accept: "application/json" }, cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || payload?.success !== true) return new NextResponse("تعذر التحقق من العرض حالياً. حاول مرة أخرى.", { status: 502 });
    const offer = (payload?.data?.offers || []).find((item) => String(item.id) === offerId);
    if (!offer || typeof offer.clickUrl !== "string") return new NextResponse("هذا العرض لم يعد متاحاً. حدّث قائمة العروض.", { status: 404 });
    const clickUrl = new URL(offer.clickUrl);
    if (clickUrl.protocol !== "https:" || clickUrl.hostname !== "offerwall.gg" || !clickUrl.pathname.startsWith("/wall/" + publicKey + "/click/")) return new NextResponse("تعذر التحقق من رابط العرض.", { status: 502 });
    // Record the start without touching the wallet. Failure to record must not block the offer.
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (supabaseUrl && serviceRoleKey) {
        const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
        const { error } = await admin.from("offer_completion_tracking").insert({
          user_id: userId, provider: "gg", offer_id: offerId,
          offer_name: String(offer.name || "Offerwall.GG task").slice(0, 180),
          status: "pending", points: 0
        });
        if (error) console.error("Offer start tracking failed:", error.message);
      }
    } catch (trackingError) {
      console.error("Offer start tracking failed:", trackingError?.message || trackingError);
    }
    return NextResponse.redirect(clickUrl, 302);
  } catch (error) {
    console.error("Offerwall click redirect failed:", error.message);
    return new NextResponse("حدث خطأ أثناء فتح العرض. حاول مجدداً.", { status: 502 });
  }
}
