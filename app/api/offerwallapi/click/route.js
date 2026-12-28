import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function equalHex(expected, supplied) {
  if (!/^[a-f0-9]{64}$/i.test(supplied || "")) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const userId = params.get("u") || "";
    const offerId = params.get("o") || "";
    const expires = params.get("e") || "";
    const destination = params.get("d") || "";
    const signature = params.get("s") || "";
    const secret = process.env.OFFERWALLAPI_SECRET_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!secret || !supabaseUrl || !serviceRoleKey || process.env.OFFERWALLAPI_ENABLED !== "true") {
      return new Response("OfferwallAPI is not enabled", { status: 503 });
    }
    if (!/^[0-9a-f-]{36}$/i.test(userId) || !offerId || offerId.length > 180 ||
        !/^\d{10}$/.test(expires) || Number(expires) < Math.floor(Date.now() / 1000)) {
      return new Response("Invalid or expired offer link", { status: 400 });
    }
    let target;
    try { target = new URL(destination); } catch { return new Response("Invalid destination", { status: 400 }); }
    if (target.protocol !== "https:" || target.hostname !== "offerwallapi.com") {
      return new Response("Untrusted destination", { status: 400 });
    }
    const message = [userId, offerId, expires, target.toString()].join("\n");
    const expected = createHmac("sha256", secret).update(message, "utf8").digest("hex");
    if (!equalHex(expected, signature)) return new Response("Invalid offer signature", { status: 403 });

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: authUser, error: userError } = await admin.auth.admin.getUserById(userId);
    if (userError || !authUser?.user) return new Response("Unknown user", { status: 404 });

    const { error } = await admin.from("offer_completion_tracking").insert({
      user_id: userId,
      provider: "api",
      offer_id: offerId,
      offer_name: "OfferwallAPI offer",
      status: "pending",
      points: 0,
      metadata: { started_via: "tracked_click" }
    });
    if (error) {
      console.error("OfferwallAPI click tracking failed:", error.message);
      return new Response("Unable to record offer start", { status: 500 });
    }
    return NextResponse.redirect(target.toString(), 302);
  } catch (error) {
    console.error("OfferwallAPI click error:", error?.message || error);
    return new Response("Offer start failed", { status: 500 });
  }
}
