import { createHmac, timingSafeEqual } from "node:crypto";
import { userPointsForPayout } from "./reward-policy.js";

const MAX_POINTS = 2_147_483_647;
const POINT_SCALE = 10_000;
const CONVERSIONS_URL = "https://offerwall.gg/api/v1/conversions";

function getValue(params, ...names) {
  for (const name of names) {
    const value = params.get(name);
    if (value !== null && value !== "") return value;
  }
  return "";
}

function validSignature(userId, transactionId, amountText, signature, secret) {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${userId}:${transactionId}:${amountText}`, "utf8")
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// Parse the exact signed decimal without rounding it. Four decimal places are
// supported by Offerwall.GG; converting to scaled integer avoids float drift.
function parseScaledAmount(amountText) {
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(amountText)) return null;
  const negative = amountText.startsWith("-");
  const unsigned = negative ? amountText.slice(1) : amountText;
  const [whole, fraction = ""] = unsigned.split(".");
  const scaled = BigInt(whole) * BigInt(POINT_SCALE) +
    BigInt((fraction + "0000").slice(0, 4));
  if (scaled > BigInt(MAX_POINTS) * BigInt(POINT_SCALE)) return null;
  return negative ? -scaled : scaled;
}

// payoutUsd in the callback is not covered by the partner's signature, so read
// it from their authenticated conversions API instead.
async function fetchConversion(transactionId, { publicKey, secret, fetch }) {
  const url = new URL(CONVERSIONS_URL);
  url.searchParams.set("appId", publicKey);
  url.searchParams.set("transactionId", transactionId);
  const response = await fetch(url, {
    headers: { "X-Api-Key": secret, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  const conversions = payload?.success === true ? payload.data?.conversions : null;
  if (!Array.isArray(conversions)) throw new Error("Unexpected response");
  return conversions.find((item) => item?.transactionId === transactionId) || null;
}

const ok = () => ({ status: 200, body: "OK" });
const fail = (status, error) => ({ status, body: { error } });

// Processes one postback. `rpc(name, args)` runs a database function with the
// service role; it and `fetch` are passed in so tests never reach live services.
export async function processPostback(params, { publicKey, secret, rpc, fetch, track }) {
  const userId = getValue(params, "userId", "user_id", "subid", "user");
  const transactionId = getValue(params, "transactionId", "transaction_id", "txid", "trans_id", "tx");
  const amountText = getValue(params, "currencyAmount", "amount", "points", "reward");
  const signature = getValue(params, "signature", "sig", "hash");
  const status = getValue(params, "status") || "credited";
  const test = getValue(params, "test");
  const offerName = getValue(params, "offerName", "offer_name", "offer") || "Offerwall offer";
  const offerId = getValue(params, "offerId", "offer_id");
  const goalId = getValue(params, "goalId", "goal_id");

  if (!userId || !transactionId || !amountText || !signature) {
    return fail(400, "Missing required postback fields");
  }

  // Verify the original text exactly as received; never normalize before HMAC.
  if (!validSignature(userId, transactionId, amountText, signature, secret)) {
    return { status: 403, body: "FORBIDDEN" };
  }

  // Dashboard test callbacks use synthetic IDs and must never touch wallets.
  if (test === "1" || test === "true") return ok();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return fail(400, "Invalid userId");
  }
  if (status !== "credited" && status !== "reversed") {
    return fail(400, "Unsupported status");
  }

  // currencyAmount authenticates the callback and its sign authenticates the
  // unsigned status. It is the partner's 100% value, never the user's reward.
  const scaledAmount = parseScaledAmount(amountText);
  if (
    scaledAmount === null ||
    (status === "credited" && scaledAmount < 0n) ||
    (status === "reversed" && scaledAmount >= 0n)
  ) {
    return fail(400, "currencyAmount must have up to 4 decimals and a sign matching status");
  }

  let amount;
  if (status === "credited") {
    let conversion;
    try {
      conversion = await fetchConversion(transactionId, { publicKey, secret, fetch });
    } catch (error) {
      console.error("Offerwall conversion lookup failed:", error.message);
      return fail(503, "Could not verify conversion");
    }
    // A non-2xx answer makes the partner retry, so nothing is lost here.
    if (!conversion || conversion.status === "pending") {
      return fail(503, "Conversion is not confirmed yet");
    }
    if (String(conversion.userId).toLowerCase() !== userId.toLowerCase()) {
      console.error("Offerwall conversion user mismatch:", transactionId);
      return fail(409, "Conversion does not match this user");
    }
    // A delayed credit for a conversion that was since taken back is not owed.
    if (conversion.status === "reversed" || conversion.status === "rejected") return ok();
    if (conversion.status !== "credited") return fail(503, "Unexpected conversion status");

    const points = userPointsForPayout(conversion.payoutUsd);
    if (points === null) {
      console.error("Offerwall conversion has an invalid payoutUsd:", transactionId);
      return fail(422, "Invalid payoutUsd");
    }
    if (points === 0) {
      console.warn("Offerwall conversion is worth less than one point:", transactionId);
      return ok();
    }
    amount = points.toFixed(4);
  } else {
    // Only satisfies the function's argument check. The database debits the
    // exact points stored with the original credit and ignores this value.
    amount = (Number(-scaledAmount) / POINT_SCALE).toFixed(4);
  }

  const { data, error } = await rpc("process_offerwall_postback", {
    p_user_id: userId,
    p_transaction_id: transactionId,
    p_status: status,
    p_amount: amount,
    p_offer_name: offerName
  });

  if (error) {
    console.error("Offerwall postback database error:", error.message);
    return fail(500, "Could not process postback");
  }
  const result = Array.isArray(data) ? data[0] : data;
  if (result?.result === "reversal_without_credit") {
    return fail(409, "Original credit not found");
  }

  // Keep the completion ledger separate from wallet processing. The wallet RPC
  // remains the sole authority for credits and reversals.
  if (typeof track === "function" && (result?.result === "credited" || result?.result === "reversed")) {
    try {
      await track({
        userId,
        transactionId,
        offerName: offerName.slice(0, 180),
        offerId: offerId.slice(0, 180),
        goalId: goalId.slice(0, 180),
        status: result.result,
        points: status === "credited" ? Number(amount) : null
      });
    } catch (trackingError) {
      console.error("Offer completion tracking failed:", trackingError?.message || trackingError);
    }
  }

  // Notify the user only after a newly credited task. Notification failure must
  // never make the partner retry a credit that has already been processed.
  if (result?.result === "credited" && status === "credited") {
    const { error: notificationError } = await rpc("create_task_completed_notification", {
      p_user_id: userId,
      p_offer_name: offerName,
      p_reference: transactionId
    });
    if (notificationError) {
      console.error("Offerwall completion notification error:", notificationError.message);
    }
  }

  return ok();
}
