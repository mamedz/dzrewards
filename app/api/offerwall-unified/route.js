import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";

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
  const providers = { offerwallMe: false };
  const errors = [];

  // Offerwall.GG has been removed. Load only active approved providers.

  // Offerwall.me feeds. Each module is independent: an unavailable module
  // must not hide results from another module.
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
    const safeLaunch = (value) => { try { const u = new URL(value); return u.protocol === "https:" && ["offerwall.me", "www.offerwall.me"].includes(u.hostname) && !u.username && !u.password ? u.toString() : null; } catch { return null; } };
    // Task destinations may be advertiser-owned HTTPS pages; open them in the user's browser.
    const safeTaskDestination = (value) => { try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null; } catch { return null; } };
    const makeMeItem = (kind, item) => {
      const url = kind === "tasks" ? safeTaskDestination(item?.url) : safeLaunch(item?.url);
      // A task remains available even when Offerwall.me has no destination URL.
      // In that case the user can read its instructions and submit proof directly.
      if (!url && kind !== "tasks") return null;
      const id = String(item.id ?? item.campaign_id ?? item.title ?? "");
      if (!id || id.length > 180) return null;
      const rawReward = Number(item.reward);
      const reward = Number.isFinite(rawReward) && rawReward > 0 ? Math.floor(rawReward * 1000 / 1000) : 0;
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
        // same configured 1,000-units-per-USD rate and full user reward.
        goals: Array.isArray(item.steps) ? item.steps.map((step, index) => ({
          goalId: String(step?.id ?? index + 1),
          description: typeof step?.label === "string" ? step.label : (typeof step?.name === "string" ? step.name : "مرحلة إنجاز"),
          reward: Number.isFinite(Number(step?.reward)) && Number(step?.reward) > 0 ? Math.floor(Number(step.reward) * 1000 / 1000) : 0,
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
        // Keep every valid partner campaign, including variable-reward offers
        // whose base reward is zero but whose individual goals carry rewards.
        // Do not silently discard feed rows based on a listing reward field.
        if (normalized) offers.push(normalized);
      }
    }
  } else if (mePublic && meToken && meSecret) {
    errors.push("me-inputs");
    for (const key of Object.keys(moduleStatus)) moduleStatus[key] = "error";
  }


  const counts = {
    all: offers.length,
    offerwallMe: offers.filter((o) => o.provider === "me").length,
    offers: offers.filter((o) => o.kind === "offers").length,
    surveys: offers.filter((o) => o.kind === "surveys").length,
    ptc: offers.filter((o) => o.kind === "ptc").length,
    shortlinks: offers.filter((o) => o.kind === "shortlinks").length,
    tasks: offers.filter((o) => o.kind === "tasks").length
  };

  offers.sort((a, b) => (Number(b.reward) || 0) - (Number(a.reward) || 0));
  // An empty feed is not an outage: Offerwall.me returns 404 "No data found"
  // for disabled or currently empty modules. Preserve the per-module status so
  // the UI can distinguish an empty country/device inventory from a real failure.
  const hasModuleError = Object.values(moduleStatus).some((status) => status === "error");
  const hasAnyModuleResponse = Object.values(moduleStatus).some((status) => status === "ok" || status === "empty");
  if (!hasAnyModuleResponse && hasModuleError) {
    return NextResponse.json({ error: "تعذر الاتصال بمصادر عروض Offerwall.me حالياً.", providers, counts, moduleStatus }, { status: 502 });
  }
  return NextResponse.json({ offers, providers, counts, moduleStatus }, { headers: { "Cache-Control": "private, no-store" } });
}
