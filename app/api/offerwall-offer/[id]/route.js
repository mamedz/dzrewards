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
  if (!/^\\d+$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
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
    return NextResponse.json({
      offer: {
        id: String(offer.id ?? id),
        name: typeof offer.name === "string" ? offer.name : null,
        description: typeof offer.description === "string" ? offer.description : null,
        requirements: typeof offer.requirements === "string" ? offer.requirements : null,
        goals: Array.isArray(offer.goals) ? offer.goals.map((goal) => ({
          goalId: typeof goal.goalId === "string" ? goal.goalId : null,
          description: typeof goal.description === "string" ? goal.description : null,
          optional: Boolean(goal.optional)
        })) : []
      }
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (fetchError) {
    console.error("Offerwall offer detail fetch failed:", fetchError.message);
    return NextResponse.json({ error: "حدث خطأ أثناء الاتصال بمزود العروض." }, { status: 502 });
  }
}
