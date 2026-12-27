import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secretKey = process.env.OFFERWALL_SECRET_KEY;

  if (!supabaseUrl || !anonKey || !publicKey || !secretKey) {
    return NextResponse.json({ error: "خدمة العروض غير مهيأة حالياً." }, { status: 503 });
  }

  const { id } = await params;
  if (!/^\d+$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
    return NextResponse.json({ error: "معرّف العرض غير صالح." }, { status: 400 });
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

  const url = new URL(`https://offerwall.gg/api/v1/offers/${Number(id)}`);
  url.searchParams.set("appId", publicKey);
  url.searchParams.set("userId", data.user.id);

  try {
    const response = await fetch(url, {
      headers: { "X-Api-Key": secretKey, Accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json();
    if (!response.ok || payload?.success !== true || !payload?.data?.offer) {
      const status = response.status === 404 ? 404 : response.status === 429 ? 429 : 502;
      return NextResponse.json({
        error: response.status === 404
          ? "هذا العرض لم يعد متاحاً. حدّث قائمة العروض."
          : "تعذر جلب متطلبات العرض من المزود. حاول مرة أخرى."
      }, { status });
    }

    const offer = payload.data.offer;
    const locale = new URL(request.url).searchParams.get("locale");
    const targetLanguage = ["ar", "fr", "en"].includes(locale) ? locale : null;

    // Translate public partner copy only. Keep every original string alongside it.
    // If the free translation provider is unavailable or rate-limited, originals remain usable.
    async function translateText(value) {
      if (typeof value !== "string" || !value.trim() || !targetLanguage) {
        return { text: value, translated: false };
      }

      const chunks = value.match(/[\\s\\S]{1,280}/g) || [];
      const translatedChunks = [];

      for (const chunk of chunks) {
        let translated = "";

        // Provider 1: Google Translate public endpoint.
        try {
          const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
          endpoint.searchParams.set("client", "gtx");
          endpoint.searchParams.set("sl", "auto");
          endpoint.searchParams.set("tl", targetLanguage);
          endpoint.searchParams.set("dt", "t");
          endpoint.searchParams.set("q", chunk);
          const response = await fetch(endpoint, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(7000),
            cache: "no-store"
          });
          if (response.ok) {
            const payload = await response.json();
            translated = Array.isArray(payload?.[0])
              ? payload[0].map((part) => Array.isArray(part) ? part[0] : "").join("")
              : "";
          }
        } catch {}

        // Provider 2: MyMemory fallback if Google is unavailable.
        if (!translated.trim()) {
          try {
            const endpoint = new URL("https://api.mymemory.translated.net/get");
            endpoint.searchParams.set("q", chunk);
            endpoint.searchParams.set("langpair", `autodetect|${targetLanguage}`);
            const response = await fetch(endpoint, {
              headers: { Accept: "application/json" },
              signal: AbortSignal.timeout(7000),
              cache: "no-store"
            });
            if (response.ok) {
              const payload = await response.json();
              if (payload?.responseStatus === 200) {
                translated = typeof payload?.responseData?.translatedText === "string"
                  ? payload.responseData.translatedText
                  : "";
              }
            }
          } catch {}
        }

        if (!translated.trim()) return { text: value, translated: false };
        translatedChunks.push(translated);
      }

      const text = translatedChunks.join("");
      return { text, translated: text.trim() !== value.trim() };
    }

    const original = {
      description: typeof offer.description === "string" ? offer.description : null,
      requirements: typeof offer.requirements === "string" ? offer.requirements : null,
      goals: Array.isArray(offer.goals) ? offer.goals.map((goal) => ({
        goalId: typeof goal.goalId === "string" ? goal.goalId : null,
        description: typeof goal.description === "string" ? goal.description : null,
        optional: Boolean(goal.optional)
      })) : []
    };
    const descriptionResult = await translateText(original.description);
    const requirementsResult = await translateText(original.requirements);
    const goalResults = await Promise.all(original.goals.map(async (goal) => ({
      ...goal,
      ...(await translateText(goal.description))
    })));
    const translated = targetLanguage ? {
      description: descriptionResult.text,
      requirements: requirementsResult.text,
      goals: goalResults.map(({ translated: _translated, ...goal }) => goal),
      available: [descriptionResult, requirementsResult, ...goalResults].some((item) => item.translated)
    } : null;

    return NextResponse.json({
      offer: {
        id: String(offer.id ?? id),
        name: typeof offer.name === "string" ? offer.name : null,
        ...original,
        translated
      }
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (fetchError) {
    console.error("Offerwall offer detail fetch failed:", fetchError.message);
    return NextResponse.json({ error: "حدث خطأ أثناء الاتصال بمزود العروض." }, { status: 502 });
  }
}
