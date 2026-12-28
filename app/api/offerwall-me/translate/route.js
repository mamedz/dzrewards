import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function translateText(value, language) {
  if (typeof value !== "string" || !value.trim()) return value;
  const chunks = value.match(/[\\s\\S]{1,280}/g) || [];
  const output = [];
  for (const chunk of chunks) {
    let translated = "";
    try {
      const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
      endpoint.searchParams.set("client", "gtx");
      endpoint.searchParams.set("sl", "auto");
      endpoint.searchParams.set("tl", language);
      endpoint.searchParams.set("dt", "t");
      endpoint.searchParams.set("q", chunk);
      const response = await fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(7000) });
      if (response.ok) {
        const data = await response.json();
        translated = Array.isArray(data?.[0]) ? data[0].map(part => Array.isArray(part) ? part[0] : "").join("") : "";
      }
    } catch {}
    if (!translated.trim()) {
      try {
        const endpoint = new URL("https://api.mymemory.translated.net/get");
        endpoint.searchParams.set("q", chunk);
        endpoint.searchParams.set("langpair", "autodetect|" + language);
        const response = await fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(7000) });
        if (response.ok) {
          const data = await response.json();
          if (data?.responseStatus === 200) translated = data?.responseData?.translatedText || "";
        }
      } catch {}
    }
    const clean = translated.replace(/<[^>]*>/g, "").replace(/&(?:amp|lt|gt|quot|#39);/g, " ").trim();
    const compact = clean.replace(/\s+/g, "");
    const repetitive = compact.length > 8 && new Set(compact).size <= 3;
    const looksBroken = !clean || repetitive || clean.length < Math.min(4, chunk.trim().length / 3);
    if (looksBroken) return value;
    output.push(clean);
  }
  return output.join("");
}

export async function POST(request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return NextResponse.json({ error: "الخدمة غير مهيأة." }, { status: 503 });
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });
  const supabase = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) return NextResponse.json({ error: "انتهت جلسة الدخول." }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "طلب غير صالح." }, { status: 400 }); }
  const language = ["ar", "fr", "en"].includes(body?.locale) ? body.locale : null;
  const description = typeof body?.description === "string" ? body.description.slice(0, 5000) : null;
  const requirements = typeof body?.requirements === "string" ? body.requirements.slice(0, 5000) : null;
  const goals = Array.isArray(body?.goals) ? body.goals.slice(0, 30).map(goal => ({
    goalId: String(goal?.goalId || "").slice(0, 100),
    description: typeof goal?.description === "string" ? goal.description.slice(0, 1500) : "",
    optional: Boolean(goal?.optional)
  })) : [];
  if (!language) return NextResponse.json({ error: "لغة الترجمة غير مدعومة." }, { status: 400 });
  const [translatedDescription, translatedRequirements, translatedGoals] = await Promise.all([
    translateText(description, language),
    translateText(requirements, language),
    Promise.all(goals.map(async goal => ({ ...goal, description: await translateText(goal.description, language) })))
  ]);
  const translated = {
    description: translatedDescription,
    requirements: translatedRequirements,
    goals: translatedGoals,
    available: (description && translatedDescription !== description) ||
      (requirements && translatedRequirements !== requirements) ||
      goals.some((goal, index) => translatedGoals[index].description !== goal.description)
  };
  return NextResponse.json({ translated }, { headers: { "Cache-Control": "private, no-store" } });
}
