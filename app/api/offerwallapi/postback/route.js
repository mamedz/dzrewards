import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeHexEqual(expected, received, length) {
  if (typeof received !== "string" || received.length !== length || !new RegExp(`^[a-f0-9]{${length}}$`, "i").test(received)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readParams(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = await request.json();
    return new URLSearchParams(Object.entries(body || {}).map(([key, value]) => [key, String(value ?? "")]));
  }
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const params = new URLSearchParams();
    for (const [key, value] of form.entries()) if (typeof value === "string") params.set(key, value);
    return params;
  }
  return new URLSearchParams(await request.text());
}

function verifySignature(params, secret) {
  const subId = params.get("subId") || "";
  const transId = params.get("transId") || "";
  const reward = params.get("reward") || "";
  const payload = subId + transId + reward;
  const signature2 = params.get("signature2") || "";
  const signature = params.get("signature") || "";

  if (signature2) {
    const expected = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
    if (safeHexEqual(expected, signature2, 64)) return true;
  }
  if (signature) {
    const expected = createHash("md5").update(payload + secret, "utf8").digest("hex");
    if (safeHexEqual(expected, signature, 32)) return true;
  }
  return false;
}

function parseReward(value) {
  if (typeof value !== "string" || !/^\d{1,12}(?:\.\d{1,4})?$/.test(value)) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= 2147483647 ? amount : null;
}

export async function POST(request) {
  try {
    const secret = process.env.OFFERWALLAPI_SECRET_KEY;
    if (!secret) return new Response("postback not configured", { status: 503 });

    const params = await readParams(request);
    const subId = params.get("subId") || "";
    const transId = params.get("transId") || "";
    const rewardText = params.get("reward") || "";
    const status = params.get("status") || "";
    const debug = params.get("debug") === "1";
    const offerName = (params.get("offer_name") || "OfferwallAPI offer").slice(0, 180);
    const offerType = (params.get("offer_type") || "offer").slice(0, 40);

    if (!subId || !transId || !rewardText || !status) {
      return new Response("missing parameters", { status: 400 });
    }
    if (!verifySignature(params, secret)) {
      return new Response("invalid signature", { status: 403 });
    }
    if (!/^[12]$/.test(status)) return new Response("invalid status", { status: 400 });

    // Provider integration tests must never create or alter a real wallet balance.
    if (debug || offerType === "test" || transId.startsWith("test-")) {
      return new Response("ok", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }

    // Live rewards remain disabled until the app is approved, currency settings
    // are confirmed, and the operator explicitly enables the feature flag.
    if (process.env.OFFERWALLAPI_ENABLED !== "true") {
      return new Response("offerwallapi disabled", { status: 503 });
    }

    if (!UUID_RE.test(subId)) return new Response("invalid subId", { status: 400 });
    const rewardValue = params.get("reward_value") || "";
    const expectedRewardValue = process.env.OFFERWALLAPI_REWARD_VALUE || "";
    if (!expectedRewardValue || rewardValue !== expectedRewardValue) {
      return new Response("reward value mismatch", { status: 400 });
    }
    const points = parseReward(rewardText);
    if (points === null) return new Response("invalid reward", { status: 400 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) return new Response("server configuration error", { status: 500 });

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const providerTransactionId = "offerwallapi:" + transId;
    const { data, error } = await supabase.rpc("process_offerwall_postback", {
      p_user_id: subId,
      p_transaction_id: providerTransactionId,
      p_status: status === "2" ? "reversed" : "credited",
      p_amount: points,
      p_offer_name: offerName
    });
    if (error) {
      console.error("OfferwallAPI wallet processing failed:", error.message);
      return new Response("database error", { status: 500 });
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.result === "reversal_without_credit") {
      return new Response("original credit not found", { status: 409 });
    }

    if (status === "1" && ["credited", "duplicate"].includes(result?.result)) {
      const trackingPayload = {
        user_id: subId,
        provider: "api",
        offer_name: offerName,
        status: "completed",
        points,
        transaction_id: providerTransactionId,
        confirmed_at: new Date().toISOString(),
        metadata: {
          offer_type: offerType,
          reward_name: params.get("reward_name") || null,
          country: params.get("country") || null,
          payout: params.get("payout") || null
        }
      };
      const { data: existingTracking, error: lookupError } = await supabase.from("offer_completion_tracking")
        .select("id").eq("provider", "api").eq("transaction_id", providerTransactionId).maybeSingle();
      if (lookupError) {
        console.error("OfferwallAPI tracking lookup failed:", lookupError.message);
        return new Response("tracking error", { status: 500 });
      }
      const trackingResult = existingTracking
        ? await supabase.from("offer_completion_tracking").update(trackingPayload).eq("id", existingTracking.id)
        : await supabase.from("offer_completion_tracking").insert(trackingPayload);
      if (trackingResult.error) {
        console.error("OfferwallAPI tracking write failed:", trackingResult.error.message);
        return new Response("tracking error", { status: 500 });
      }
    } else if (status === "2") {
      const { error: trackingError } = await supabase.from("offer_completion_tracking")
        .update({ status: "reversed", updated_at: new Date().toISOString() })
        .eq("provider", "api").eq("transaction_id", providerTransactionId);
      if (trackingError) {
        console.error("OfferwallAPI reversal tracking failed:", trackingError.message);
        return new Response("tracking error", { status: 500 });
      }
    }

    return new Response("ok", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("OfferwallAPI postback error:", error?.message || error);
    return new Response("postback error", { status: 500 });
  }
}

export async function GET() {
  return new Response("OfferwallAPI postback endpoint", {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
}
