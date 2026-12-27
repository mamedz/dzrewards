import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { userPointsForOffer, userUsdForOffer } from "../../../lib/reward-policy.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secretKey = process.env.OFFERWALL_SECRET_KEY;

  if (!supabaseUrl || !anonKey || !publicKey || !secretKey) {
    return NextResponse.json({ error: "خدمة العروض غير مهيأة حالياً." }, { status: 503 });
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

  const url = new URL("https://offerwall.gg/api/v1/offers");
  url.searchParams.set("appId", publicKey);
  url.searchParams.set("userId", data.user.id);
  url.searchParams.set("limit", "50");
  url.searchParams.set("page", "1");

  // Prefer Cloudflare's visitor IP; retain Netlify compatibility for the existing deployment.
  const clientIp = request.headers.get("cf-connecting-ip")?.trim() || request.headers.get("x-nf-client-connection-ip")?.trim();
  const userAgent = request.headers.get("user-agent")?.trim();
  if (clientIp) url.searchParams.set("ip", clientIp);
  if (userAgent) url.searchParams.set("userAgent", userAgent.slice(0, 512));

  try {
    const response = await fetch(url, {
      headers: { "X-Api-Key": secretKey, Accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json();
    if (!response.ok || payload?.success !== true) {
      console.error("Offerwall offers API rejected request:", response.status, payload?.error || "Unknown error");
      return NextResponse.json({ error: "تعذر جلب العروض حالياً. حاول مرة أخرى لاحقاً." }, { status: 502 });
    }

    const offers = Array.isArray(payload?.data?.offers) ? payload.data.offers : [];
    const expires = Math.floor(Date.now() / 1000) + 600;
    const safeOffers = offers.filter((offer) => {
      try {
        return offer &&
          Number.isSafeInteger(Number(offer.id)) &&
          typeof offer.name === "string" &&
          typeof offer.clickUrl === "string" &&
          new URL(offer.clickUrl).hostname === "offerwall.gg";
      } catch {
        return false;
      }
    }).map((offer) => {
      const offerId = String(Number(offer.id));
      const userToken = Buffer.from(data.user.id).toString("base64url");
      const signature = createHmac("sha256", secretKey)
        .update(userToken + ":" + offerId + ":" + expires)
        .digest("hex");

      // Return only fields used by the DZ Rewards UI. Never expose the
      // partner's original reward, currency amount, or formatted full value.
      return {
        id: offerId,
        name: offer.name,
        image: (() => {
          try {
            const imageUrl = new URL(offer.image);
            return imageUrl.protocol === "https:" ? imageUrl.toString() : null;
          } catch {
            return null;
          }
        })(),
        category: typeof offer.category === "string" ? offer.category : null,
        type: typeof offer.type === "string" ? offer.type : null,
        requirements: typeof offer.requirements === "string" ? offer.requirements : null,
        rewardIsVariable: Boolean(offer.rewardIsVariable),
        reward: userPointsForOffer(offer, payload.data.currency?.perUsd),
        rewardUsd: userUsdForOffer(offer, payload.data.currency?.perUsd),
        launchUrl: "/api/offerwall-click?offerId=" + encodeURIComponent(offerId) + "&expires=" + expires + "&user=" + userToken + "&signature=" + signature
      };
    });;

    return NextResponse.json({
      offers: safeOffers,
      pagination: payload.data.pagination || null
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (fetchError) {
    console.error("Offerwall offers fetch failed:", fetchError.message);
    return NextResponse.json({ error: "حدث خطأ أثناء الاتصال بمزود العروض." }, { status: 502 });
  }
}
