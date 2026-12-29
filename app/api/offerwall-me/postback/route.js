import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXPECTED_REWARD_VALUE = 1000;
const USER_POINTS_PER_USD = 1_000; // Offerwall.me reports the user's reward at 1,000 points per USD
const DECIMAL_SCALE = 1_000_000n;

function safeEqualHex(a, b) {
  if (!/^[a-f0-9]{32}$/i.test(a) || !/^[a-f0-9]{32}$/i.test(b)) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

function parseRewardUnits(value) {
  if (typeof value !== "string" || !/^\d{1,9}(?:\.\d{1,6})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * DECIMAL_SCALE + BigInt(fraction.padEnd(6, "0"));
}

async function readParams(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const body = await request.json();
    return new URLSearchParams(Object.entries(body || {}).map(([k, v]) => [k, String(v ?? "")]));
  }
  if (type.includes("multipart/form-data")) {
    const form = await request.formData();
    const params = new URLSearchParams();
    for (const [k, v] of form.entries()) if (typeof v === "string") params.set(k, v);
    return params;
  }
  return new URLSearchParams(await request.text());
}

export async function POST(request) {
  try {
    const secret = process.env.OFFERWALLME_SECRET_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret || !supabaseUrl || !serviceRoleKey) {
      console.error("Offerwall.me postback environment is not configured.");
      return new Response("server configuration error", { status: 500 });
    }

    const params = await readParams(request);
    const subId = params.get("subId") || "";
    const transId = params.get("transId") || "";
    const rewardText = params.get("reward") || "";
    const signature = params.get("signature") || "";
    const status = params.get("status") || "1";
    const offerName = (params.get("offer_name") || "Offerwall.me task").slice(0, 180);
    // Preserve partner-supplied milestone identifiers when the callback includes them.
    const goalId = (params.get("goal_id") || params.get("goalId") || params.get("step_id") || params.get("stepId") || params.get("level_id") || params.get("levelId") || "").slice(0, 160);
    const goalLabel = (params.get("goal_name") || params.get("goalName") || params.get("step_name") || params.get("stepName") || params.get("level_name") || params.get("levelName") || "").slice(0, 180);
    const rewardValueText = params.get("reward_value");

    if (!subId || !transId || !rewardText || !signature) {
      return new Response("missing parameters", { status: 400 });
    }

    const expected = createHash("md5").update(subId + transId + rewardText + secret, "utf8").digest("hex");
    if (!safeEqualHex(expected, signature)) {
      return new Response("invalid signature", { status: 403 });
    }

    // Integration-test callbacks and synthetic IDs must never affect real wallets.
    if (params.get("debug") === "1" || params.get("test") === "1" || !UUID_RE.test(subId)) {
      return new Response("ok", { status: 200 });
    }

    if (!/^[1-2]$/.test(status)) return new Response("unsupported status", { status: 400 });

    // Placement is configured as 1,000 virtual currency units per USD.
    // Reject missing/mismatched rates rather than silently mis-crediting users.
    if (rewardValueText !== String(EXPECTED_REWARD_VALUE)) {
      console.error("Offerwall.me reward_value mismatch:", rewardValueText);
      return new Response("reward value mismatch", { status: 400 });
    }

    const rewardScaled = parseRewardUnits(rewardText);
    if (rewardScaled === null || rewardScaled <= 0n) {
      return new Response("invalid reward", { status: 400 });
    }

    // reward / 1,000 placement units per USD × 1,000 user points per USD.
    // Integer wallet points are rounded down; reversals replay the original credit amount in the DB.
    const points = (rewardScaled * BigInt(USER_POINTS_PER_USD)) /
      (BigInt(EXPECTED_REWARD_VALUE) * DECIMAL_SCALE);
    if (points <= 0n || points > 2_147_483_647n) {
      return new Response("reward below one point or above wallet limit", { status: 400 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await supabase.rpc("process_offerwall_postback", {
      p_user_id: subId,
      p_transaction_id: "offerwallme:" + transId,
      p_status: status === "2" ? "reversed" : "credited",
      p_amount: Number(points),
      p_offer_name: offerName
    });
    if (error) {
      console.error("Offerwall.me postback database error:", error.message);
      return new Response("database error", { status: 500 });
    }
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.result === "reversal_without_credit") {
      return new Response("original credit not found", { status: 409 });
    }
    // Mirror the partner-confirmed state in the offer ledger; wallet processing above
    // remains the only code path that changes a user's balance.
    if (status === "1" && result?.result === "credited") {
      const { data: pending } = await supabase.from("offer_completion_tracking")
        .select("id").eq("user_id", subId).eq("provider", "me")
        .eq("offer_name", offerName).eq("status", "pending")
        .order("started_at", { ascending: false }).limit(1).maybeSingle();
      const payload = {
        user_id: subId, provider: "me", transaction_id: "offerwallme:" + transId,
        offer_name: offerName, goal_id: goalId || null, status: "completed", points: Number(points),
        metadata: goalLabel ? { goal_label: goalLabel, partner_stage: true } : { partner_stage: Boolean(goalId) },
        confirmed_at: new Date().toISOString()
      };
      const trackingResult = pending
        ? await supabase.from("offer_completion_tracking").update(payload).eq("id", pending.id)
        : await supabase.from("offer_completion_tracking").upsert(payload, { onConflict: "provider,transaction_id" });
      if (trackingResult.error) console.error("Offerwall.me tracking error:", trackingResult.error.message);
    } else if (status === "2") {
      const { error: trackingError } = await supabase.from("offer_completion_tracking")
        .update({ status: "reversed", updated_at: new Date().toISOString() })
        .eq("provider", "me").eq("transaction_id", "offerwallme:" + transId);
      if (trackingError) console.error("Offerwall.me tracking error:", trackingError.message);
    }
    return new Response("ok", { status: 200 });
  } catch (error) {
    console.error("Offerwall.me postback error:", error?.message || error);
    return new Response("postback error", { status: 500 });
  }
}

export async function GET() {
  return new Response("Offerwall.me postback endpoint", { status: 200 });
}
