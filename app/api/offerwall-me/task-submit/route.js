import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function signedIdentity(publicKey, userId, secret) {
  const expires = String(Math.floor(Date.now() / 1000) + 3600);
  const message = ["offerwall-user-v1", publicKey, userId, expires].join("\n");
  const signature = createHmac("sha256", secret).update(message, "utf8").digest("hex");
  return { expires, signature };
}

export async function POST(request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const publicKey = process.env.OFFERWALLME_PUBLIC_KEY;
    const bearerToken = process.env.OFFERWALLME_API_TOKEN;
    const secret = process.env.OFFERWALLME_SECRET_KEY;
    if (!supabaseUrl || !anonKey || !publicKey || !bearerToken || !secret) {
      return NextResponse.json({ error: "خدمة إرسال الإثبات غير مهيأة." }, { status: 503 });
    }
    const authorization = request.headers.get("authorization") || "";
    const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!accessToken) return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });
    const auth = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } }
    });
    const { data, error } = await auth.auth.getUser(accessToken);
    if (error || !data?.user?.id) return NextResponse.json({ error: "انتهت جلسة الدخول." }, { status: 401 });

    const ip = request.headers.get("cf-connecting-ip") || "";
    const country = (request.headers.get("cf-ipcountry") || "").toUpperCase();
    if (!/^[0-9a-f:.]{3,64}$/i.test(ip) || !/^[A-Z]{2}$/.test(country)) {
      return NextResponse.json({ error: "تعذر التحقق من بلدك أو عنوان اتصالك." }, { status: 400 });
    }
    const form = await request.formData();
    const taskId = String(form.get("taskId") || "");
    const taskName = String(form.get("taskName") || "Offerwall.me task").slice(0, 180);
    const proofType = String(form.get("proofType") || "Text").toLowerCase();
    if (!taskId || taskId.length > 160 || !["text", "image"].includes(proofType)) {
      return NextResponse.json({ error: "بيانات المهمة غير صالحة." }, { status: 400 });
    }
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceRoleKey) return NextResponse.json({ error: "خدمة تسجيل المهام غير مهيأة." }, { status: 503 });
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const identity = signedIdentity(publicKey, data.user.id, secret);
    const commonFields = {
      api: publicKey, token: bearerToken, id: data.user.id,
      identityExpires: identity.expires, identitySignature: identity.signature,
      country, task_id: taskId, ip
    };
    let outgoing;
    let headers = { Accept: "application/json" };
    if (proofType === "image") {
      const file = form.get("proofImage");
      if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "أرفق صورة JPG أو PNG أو WEBP لا يتجاوز حجمها 5 ميغابايت." }, { status: 400 });
      }
      const allowed = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);
      if (!allowed.has(file.type)) return NextResponse.json({ error: "نوع الصورة غير مدعوم." }, { status: 400 });
      outgoing = new FormData();
      for (const [key, value] of Object.entries(commonFields)) outgoing.set(key, value);
      outgoing.set("proofImage", file, `proof.${allowed.get(file.type)}`);
    } else {
      const proof = String(form.get("proof") || "").trim();
      if (!proof || proof.length > 4000) return NextResponse.json({ error: "اكتب الإثبات المطلوب (حتى 4000 حرف)." }, { status: 400 });
      outgoing = JSON.stringify({ ...commonFields, proof });
      headers["Content-Type"] = "application/json";
    }

    const { data: trackingRow, error: initialTrackError } = await admin.from("offer_completion_tracking").insert({
      user_id: data.user.id, provider: "me", offer_id: taskId,
      offer_name: taskName, status: "pending", points: 0,
      metadata: { submission: "sending", proof_type: proofType }
    }).select("id").single();
    if (initialTrackError) {
      console.error("Offerwall.me task tracking insert failed:", initialTrackError.message);
      return NextResponse.json({ error: "تعذر تسجيل المهمة. حاول مجدداً." }, { status: 500 });
    }

    const response = await fetch("https://offerwall.me/tasksubmit.php", {
      method: "POST", headers, body: outgoing, cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || Number(payload?.status) !== 200) {
      await admin.from("offer_completion_tracking").update({
        status: "rejected", metadata: { submission: "failed", proof_type: proofType }
      }).eq("id", trackingRow.id);
      return NextResponse.json({ error: payload?.message || payload?.error || "تعذر إرسال الإثبات إلى مزود المهمة." }, { status: 502 });
    }
    await admin.from("offer_completion_tracking").update({
      metadata: { submission: "sent", proof_type: proofType }
    }).eq("id", trackingRow.id);

    return NextResponse.json({
      success: true,
      status: String(payload?.data?.status || payload?.status_text || "pending").toLowerCase().includes("approv") ? "approved" : "pending",
      message: payload?.message || "تم إرسال الإثبات. انتظر مراجعة المزود وتأكيد المكافأة."
    });
  } catch (error) {
    console.error("Offerwall.me task submission failed:", error?.message || error);
    return NextResponse.json({ error: "حدث خطأ أثناء إرسال الإثبات." }, { status: 500 });
  }
}
