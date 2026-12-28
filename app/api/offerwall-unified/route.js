import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { userPointsForOffer } from "../../../lib/reward-policy.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function signedIdentity(publicKey, userId, secret) {
  const expires = String(Math.floor(Date.now() / 1000) + 3600);
  const message = ["offerwall-user-v1", publicKey, userId, expires].join("\n");
  const signature = createHmac("sha256", secret).update(message, "utf8").digest("hex");
  return { expires, signature };
}

function getClientIp(request) {
  const candidate = request.headers.get("cf-connecting-ip") || "";
  return /^[0-9a-f:.]{3,64}$/i.test(candidate) ? candidate : "";
}

export async function GET(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return NextResponse.json({ error: "خدمة العروض غير مهيأة." }, { status: 503 });

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user?.id) return NextResponse.json({ error: "انتهت جلسة الدخول." }, { status: 401 });

  const userId = String(data.user.id);
  const clientIp = getClientIp(request);
  const userAgent = (request.headers.get("user-agent") || "").slice(0, 512);
  const country = (request.headers.get("cf-ipcountry") || "").toUpperCase();
  const offers = [];
  const providers = { offerwallGG: false, offerwallMe: false };
  const errors = [];

  // Existing Offerwall.GG feed — isolated so a temporary partner outage
  // does not hide offers from the other provider.
  const ggPublic = process.env.OFFERWALL_PUBLIC_KEY;
  const ggSecret = process.env.OFFERWALL_SECRET_KEY;
  if (ggPublic && ggSecret && clientIp) {
    try {
      const fetchPage = async (page) => {
        const url = new URL("https://offerwall.gg/api/v1/offers");
        url.searchParams.set("appId", ggPublic);
        url.searchParams.set("userId", userId);
        url.searchParams.set("limit", "200");
        url.searchParams.set("page", String(page));
        url.searchParams.set("ip", clientIp);
        if (userAgent) url.searchParams.set("userAgent", userAgent);
        const response = await fetch(url, { headers: { "X-Api-Key": ggSecret, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
        const payload = await response.json();
        if (!response.ok || payload?.success !== true) throw new Error("Offerwall.GG feed unavailable");
        return payload;
      };
      const firstPage = await fetchPage(1);
      providers.offerwallGG = true;
      const totalPages = Math.min(20, Math.max(1, Number(firstPage?.data?.pagination?.pages) || 1));
      const pagePayloads = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2))
      );
      const allGgOffers = [
        ...(Array.isArray(firstPage?.data?.offers) ? firstPage.data.offers : []),
        ...pagePayloads.flatMap((payload) => Array.isArray(payload?.data?.offers) ? payload.data.offers : [])
      ];
      const uniqueGgOffers = [...new Map(allGgOffers.map((offer) => [String(offer?.id), offer])).values()];
      for (const offer of uniqueGgOffers) {
        try {
          if (!offer || !Number.isSafeInteger(Number(offer.id)) || typeof offer.name !== "string" || typeof offer.clickUrl !== "string" || new URL(offer.clickUrl).hostname !== "offerwall.gg") continue;
          const id = String(Number(offer.id));
          const expires = Math.floor(Date.now() / 1000) + 600;
          const userToken = Buffer.from(userId).toString("base64url");
          const signature = createHmac("sha256", ggSecret).update(userToken + ":" + id + ":" + expires).digest("hex");
          offers.push({
            id: "gg:" + id, provider: "gg", sourceId: id, name: offer.name,
            image: (() => { try { const u = new URL(offer.image); return u.protocol === "https:" ? u.toString() : null; } catch { return null; } })(),
            category: offer.category || offer.type || null, type: offer.type || null,
            requirements: typeof offer.requirements === "string" ? offer.requirements : null,
            rewardIsVariable: Boolean(offer.rewardIsVariable),
            reward: userPointsForOffer(offer, firstPage?.data?.currency?.perUsd),
            launchUrl: "/api/offerwall-click?offerId=" + encodeURIComponent(id) + "&expires=" + expires + "&user=" + userToken + "&signature=" + signature
          });
        } catch {}
      }
    } catch (e) {
      errors.push("gg");
      console.error("Offerwall.GG feed failed:", e?.message || e);
    }
  }

  // Offerwall.me Publisher API. Its returned URLs must be opened unchanged:
  // they carry placement tracking and the signed user identity.
  const mePublic = process.env.OFFERWALLME_PUBLIC_KEY;
  const meToken = process.env.OFFERWALLME_API_TOKEN;
  const meSecret = process.env.OFFERWALLME_SECRET_KEY;
  if (mePublic && meToken && meSecret && clientIp && /^[A-Z]{2}$/.test(country)) {
    try {
      const identity = signedIdentity(mePublic, userId, meSecret);
      const url = new URL("https://offerwall.me/offerapi.php");
      url.searchParams.set("api", mePublic);
      url.searchParams.set("id", userId);
      url.searchParams.set("ip", clientIp);
      url.searchParams.set("token", meToken);
      url.searchParams.set("country", country);
      url.searchParams.set("identityExpires", identity.expires);
      url.searchParams.set("identitySignature", identity.signature);
      const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": userAgent || "DZ-Rewards" }, cache: "no-store", signal: AbortSignal.timeout(12000) });
      const payload = await response.json();
      if (!response.ok || Number(payload?.status) !== 200 || !Array.isArray(payload?.data)) throw new Error("Offerwall.me feed unavailable");
      providers.offerwallMe = true;
      for (const offer of payload.data) {
        if (!offer || offer.id == null || typeof offer.name !== "string" || typeof offer.url !== "string") continue;
        try {
          const launch = new URL(offer.url);
          if (launch.protocol !== "https:" || !["offerwall.me", "www.offerwall.me"].includes(launch.hostname)) continue;
          const grossUnits = Number(offer.reward);
          if (!Number.isFinite(grossUnits) || grossUnits <= 0) continue;
          // Placement rate is 1,000 currency units per USD; user share is 40%.
          const points = Math.floor((grossUnits * 400) / 1000);
          if (!Number.isSafeInteger(points) || points <= 0) continue;
          const image = (() => { try { const u = new URL(offer.image); return u.protocol === "https:" ? u.toString() : null; } catch { return null; } })();
          const offerName = String(offer.title || offer.name);
          offers.push({
            id: "me:" + String(offer.id), provider: "me", sourceId: String(offer.id),
            name: offerName, image,
            category: "other", type: "offer",
            description: typeof offer.description === "string" ? offer.description : null,
            requirements: typeof offer.description === "string" ? offer.description : null,
            goals: Array.isArray(offer.steps) ? offer.steps.map((step) => ({ goalId: String(step.id || ""), description: String(step.label || ""), optional: false })) : [],
            rewardIsVariable: Boolean(offer.is_multi_step),
            reward: points,
            launchUrl: (() => { const expires = String(Math.floor(Date.now() / 1000) + 600); const target = launch.toString(); const message = [userId, String(offer.id), expires, target].join("\n"); const signature = createHmac("sha256", meSecret).update(message, "utf8").digest("hex"); const params = new URLSearchParams({ u: userId, o: String(offer.id), n: offerName, e: expires, d: target, s: signature }); return "/api/offerwall-me/click?" + params.toString(); })()
          });
        } catch {}
      }
    } catch (e) {
      errors.push("me");
      console.error("Offerwall.me feed failed:", e?.message || e);
    }
  } else if (mePublic && meToken && meSecret) {
    errors.push("me-inputs");
  }

  offers.sort((a, b) => (Number(b.reward) || 0) - (Number(a.reward) || 0));
  if (!providers.offerwallGG && !providers.offerwallMe) {
    return NextResponse.json({ error: "تعذر تحميل العروض حالياً. تحقق من اتصالك وحاول مجدداً." }, { status: 502 });
  }
  return NextResponse.json({ offers, providers }, { headers: { "Cache-Control": "private, no-store" } });
}
