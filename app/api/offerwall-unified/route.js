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
  const errors = [];
  const providers = { offerwallGG: false, offerwallMe: false, offerwallAPI: false };

  // OfferwallAPI custom feed. Keep it completely dormant until the publisher
  // app is approved and the operator explicitly enables the feature flag.
  const apiEnabled = process.env.OFFERWALLAPI_ENABLED === "true";
  const apiKey = process.env.OFFERWALLAPI_API_KEY;
  const apiBearer = process.env.OFFERWALLAPI_BEARER_TOKEN;
  const ipv4 = clientIp.split(".").length === 4 && clientIp.split(".").every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    ? clientIp : "";
  if (apiEnabled && apiKey && apiBearer && process.env.OFFERWALLAPI_SECRET_KEY && ipv4) {
    try {
      const feedUrl = new URL(
        `https://offerwallapi.com/offers-api/${encodeURIComponent(apiKey)}/${encodeURIComponent(userId)}/${encodeURIComponent(ipv4)}`
      );
      if (/^[A-Z]{2}$/.test(country)) feedUrl.searchParams.set("cc", country);
      if (userAgent) feedUrl.searchParams.set("ua", userAgent);
      const response = await fetch(feedUrl, {
        headers: { Authorization: `Bearer ${apiBearer}`, Accept: "application/json" },
        cache: "no-store", signal: AbortSignal.timeout(12000)
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || String(payload?.status) !== "200" || !Array.isArray(payload?.data)) {
        throw new Error("OfferwallAPI feed unavailable: " + String(payload?.message || response.status));
      }
      providers.offerwallAPI = true;
      const safeImage = (value) => {
        try {
          const url = new URL(value);
          return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
        } catch { return null; }
      };
      const safeLaunch = (value) => {
        try {
          const url = new URL(value);
          return url.protocol === "https:" &&
            (url.hostname === "offerwallapi.com" || url.hostname.endsWith(".offerwallapi.com")) &&
            !url.username && !url.password ? url.toString() : null;
        } catch { return null; }
      };
      for (const item of payload.data) {
        const id = String(item?.id ?? "");
        const launchUrl = safeLaunch(item?.url);
        const name = String(item?.title || "").slice(0, 180);
        if (!id || id.length > 180 || !launchUrl || !name) continue;
        const variable = Boolean(item?.variable);
        const rewardValue = Number(item?.reward);
        const category = String(item?.category || item?.type || item?.offer_type || "offer").slice(0, 40);
        const goals = Array.isArray(item?.events) ? item.events.slice(0, 30).map((event) => ({
          goalId: String(event?.id ?? "").slice(0, 120),
          description: String(event?.title || "").slice(0, 240),
          reward: Number.isFinite(Number(event?.reward)) && Number(event.reward) > 0 ? Number(event.reward) : null,
          optional: false
        })).filter((event) => event.goalId && event.description) : [];
        offers.push({
          id: "api:" + id, provider: "api", sourceId: id, kind: "offers",
          category, type: category,
          name, image: safeImage(item?.image),
          description: typeof item?.description === "string" ? item.description.slice(0, 4000) : null,
          requirements: typeof item?.requirements === "string" ? item.requirements.slice(0, 4000) : null,
          goals, hasEvents: Boolean(item?.has_events || goals.length),
          reward: !variable && Number.isFinite(rewardValue) && rewardValue > 0 ? rewardValue : null,
          rewardIsVariable: variable, launchUrl,
          currencyName: typeof item?.currency_name === "string" ? item.currency_name.slice(0, 30) : null,
          featured: Boolean(item?.featured), os: Array.isArray(item?.os) ? item.os : []
        });
      }
    } catch (e) {
      errors.push("api");
      console.error("OfferwallAPI feed failed:", e?.message || e);
    }
  }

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

  // Offerwall.me feeds. Each module is independent: an unavailable module
  // must not hide results from another module or from Offerwall.GG.
  const mePublic = process.env.OFFERWALLME_PUBLIC_KEY;
  const meToken = process.env.OFFERWALLME_API_TOKEN;
  const meSecret = process.env.OFFERWALLME_SECRET_KEY;
  const categories = { offers: [], surveys: [], ptc: [], shortlinks: [], tasks: [] };
  const moduleStatus = { offers: "disabled", surveys: "disabled", ptc: "disabled", shortlinks: "disabled", tasks: "disabled" };
  if (mePublic && meToken && meSecret && clientIp && /^[A-Z]{2}$/.test(country)) {
    const identity = signedIdentity(mePublic, userId, meSecret);
    const endpoints = {
      offers: "https://offerwall.me/offerapi.php",
      surveys: "https://offerwall.me/surveyapi.php",
      ptc: "https://offerwall.me/api.php",
      shortlinks: "https://offerwall.me/slapi.php",
      tasks: "https://offerwall.me/taskapi.php"
    };
    const fetchModule = async (key, endpoint) => {
      try {
        const url = new URL(endpoint);
        for (const [k, v] of Object.entries({
          api: mePublic, id: userId, ip: clientIp, token: meToken,
          country, identityExpires: identity.expires, identitySignature: identity.signature
        })) url.searchParams.set(k, v);
        if (key === "surveys" && userAgent) url.searchParams.set("user_agent", userAgent);
        const response = await fetch(url, {
          headers: { Accept: "application/json", "User-Agent": userAgent || "DZ-Rewards" },
          cache: "no-store", signal: AbortSignal.timeout(12000)
        });
        const payload = await response.json().catch(() => null);
        if (response.status === 404 && /no data found/i.test(String(payload?.message || payload?.error || ""))) {
          moduleStatus[key] = "empty";
          return [];
        }
        if (!response.ok || Number(payload?.status) !== 200 || !Array.isArray(payload?.data)) {
          moduleStatus[key] = response.status === 404 ? "empty" : "error";
          return [];
        }
        moduleStatus[key] = "ok";
        return payload.data;
      } catch (e) {
        moduleStatus[key] = "error";
        console.error("Offerwall.me " + key + " feed failed:", e?.message || e);
        return [];
      }
    };
    const results = await Promise.all(Object.entries(endpoints).map(async ([key, endpoint]) => [key, await fetchModule(key, endpoint)]));
    for (const [key, rows] of results) categories[key] = rows;
    providers.offerwallMe = Object.values(moduleStatus).some((s) => s === "ok");

    const safeImage = (value) => { try { const u = new URL(value); return u.protocol === "https:" ? u.toString() : null; } catch { return null; } };
    const safeLaunch = (value) => { try { const u = new URL(value); return u.protocol === "https:" && ["offerwall.me", "www.offerwall.me"].includes(u.hostname) ? u.toString() : null; } catch { return null; } };
    const makeMeItem = (kind, item) => {
      const url = safeLaunch(item?.url);
      // Tasks may legitimately have no destination URL; they are still
      // actionable through the proof-submission workflow.
      if (!url && !(kind === "tasks" && item?.has_url === false)) return null;
      const id = String(item.id ?? item.campaign_id ?? item.title ?? "");
      if (!id || id.length > 180) return null;
      const rawReward = Number(item.reward);
      const reward = Number.isFinite(rawReward) && rawReward > 0 ? Math.floor(rawReward * 400 / 1000) : 0;
      const name = String(item.title || item.name || item.shortlink || (kind === "ptc" ? "PTC" : kind)).slice(0, 180);
      const launchUrl = (() => {
        if (kind === "tasks") return url || null;
        if (kind === "offers") {
          const expires = String(Math.floor(Date.now() / 1000) + 600);
          const message = [userId, id, expires, url].join("\n");
          const signature = createHmac("sha256", meSecret).update(message, "utf8").digest("hex");
          const params = new URLSearchParams({ u: userId, o: id, n: name, e: expires, d: url, s: signature });
          return "/api/offerwall-me/click?" + params.toString();
        }
        return url;
      })();
      return {
        id: "me:" + kind + ":" + id, provider: "me", sourceId: id,
        kind, category: kind, type: kind, name, image: safeImage(item.image),
        description: typeof item.description === "string" ? item.description : null,
        requirements: typeof item.instructions === "string" ? item.instructions : null,
        // Offerwall.me multi-step offers expose each reward level in steps.
        // Their reward values use the placement currency, so convert with the
        // same configured 1,000-units-per-USD rate and 40% user share.
        goals: Array.isArray(item.steps) ? item.steps.map((step, index) => ({
          goalId: String(step?.id ?? index + 1),
          description: typeof step?.label === "string" ? step.label : (typeof step?.name === "string" ? step.name : "مرحلة إنجاز"),
          reward: userPointsForOffer({ reward: step?.reward }, 1000),
          optional: Boolean(step?.optional)
        })) : [],
        proofType: item.proof_type || null, proofText: item.proof_text || null,
        hasUrl: Boolean(item.has_url), duration: Number(item.duration) || null,
        loi: Number(item.loi) || null, conversionRate: Number(item.conversion_rate) || null,
        remainingViews: Number(item.remaining_views) || null,
        rewardIsVariable: Boolean(item.is_multi_step),
        reward, launchUrl,
        taskId: kind === "tasks" ? id : null
      };
    };
    for (const kind of Object.keys(categories)) {
      for (const item of categories[kind]) {
        const normalized = makeMeItem(kind, item);
        if (normalized && (kind === "tasks" || normalized.reward > 0)) offers.push(normalized);
      }
    }
  } else if (mePublic && meToken && meSecret) {
    errors.push("me-inputs");
    for (const key of Object.keys(moduleStatus)) moduleStatus[key] = "error";
  }


  const counts = {
    all: offers.length,
    gg: offers.filter((o) => o.provider === "gg").length,
    offerwallMe: offers.filter((o) => o.provider === "me").length,
    offerwallAPI: offers.filter((o) => o.provider === "api").length,
    offers: offers.filter((o) => o.kind === "offers" || (o.provider === "gg" && o.kind !== "surveys" && o.kind !== "tasks")).length,
    surveys: offers.filter((o) => o.kind === "surveys").length,
    ptc: offers.filter((o) => o.kind === "ptc").length,
    shortlinks: offers.filter((o) => o.kind === "shortlinks").length,
    tasks: offers.filter((o) => o.kind === "tasks").length
  };

  offers.sort((a, b) => (Number(b.reward) || 0) - (Number(a.reward) || 0));
  if (!providers.offerwallGG && !providers.offerwallMe && !providers.offerwallAPI) {
    return NextResponse.json({ error: "تعذر تحميل العروض حالياً. تحقق من اتصالك وحاول مجدداً." }, { status: 502 });
  }
  return NextResponse.json({ offers, providers, counts, moduleStatus }, { headers: { "Cache-Control": "private, no-store" } });
}
