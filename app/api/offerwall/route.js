import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_POINTS = 2_147_483_647;
const POINT_SCALE = 10_000;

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
function parseScaledPoints(amountText) {
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(amountText)) return null;
  const negative = amountText.startsWith("-");
  const unsigned = negative ? amountText.slice(1) : amountText;
  const [whole, fraction = ""] = unsigned.split(".");
  const scaled = BigInt(whole) * BigInt(POINT_SCALE) +
    BigInt((fraction + "0000").slice(0, 4));
  if (scaled === 0n || scaled > BigInt(MAX_POINTS) * BigInt(POINT_SCALE)) return null;
  return negative ? -scaled : scaled;
}

async function handle(params) {
  const userId = getValue(params, "userId", "user_id", "subid", "user");
  const transactionId = getValue(params, "transactionId", "transaction_id", "txid", "trans_id", "tx");
  const amountText = getValue(params, "currencyAmount", "amount", "points", "reward");
  const signature = getValue(params, "signature", "sig", "hash");
  const status = getValue(params, "status") || "credited";
  const test = getValue(params, "test");
  const offerName = getValue(params, "offerName", "offer_name", "offer") || "Offerwall offer";

  const secret = process.env.OFFERWALL_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secret || !supabaseUrl || !serviceRoleKey) {
    console.error("Offerwall callback environment is not configured.");
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }
  if (!userId || !transactionId || !amountText || !signature) {
    return NextResponse.json({ error: "Missing required postback fields" }, { status: 400 });
  }

  // Verify the original text exactly as received; never normalize before HMAC.
  if (!validSignature(userId, transactionId, amountText, signature, secret)) {
    return new NextResponse("FORBIDDEN", { status: 403 });
  }

  // Dashboard test callbacks use synthetic IDs and must never touch wallets.
  if (test === "1" || test === "true") return new NextResponse("OK", { status: 200 });

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  if (status !== "credited" && status !== "reversed") {
    return NextResponse.json({ error: "Unsupported status" }, { status: 400 });
  }

  const scaledAmount = parseScaledPoints(amountText);
  if (
    scaledAmount === null ||
    (status === "credited" && scaledAmount <= 0n) ||
    (status === "reversed" && scaledAmount >= 0n)
  ) {
    return NextResponse.json({
      error: "currencyAmount must be a non-zero amount with up to 4 decimals and a sign matching status"
    }, { status: 400 });
  }

  const amount = (Number(scaledAmount < 0n ? -scaledAmount : scaledAmount) / POINT_SCALE).toFixed(4);
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data, error } = await supabase.rpc("process_offerwall_postback", {
    p_user_id: userId,
    p_transaction_id: transactionId,
    p_status: status,
    p_amount: amount,
    p_offer_name: offerName
  });

  if (error) {
    console.error("Offerwall postback database error:", error.message);
    return NextResponse.json({ error: "Could not process postback" }, { status: 500 });
  }
  const result = Array.isArray(data) ? data[0] : data;
  if (result?.result === "reversal_without_credit") {
    return NextResponse.json({ error: "Original credit not found" }, { status: 409 });
  }

  // Notify the user only after a newly credited task. Notification failure must
  // never make the partner retry a credit that has already been processed.
  if (result?.result === "credited" && status === "credited") {
    const { error: notificationError } = await supabase.rpc("create_task_completed_notification", {
      p_user_id: userId,
      p_offer_name: offerName,
      p_reference: transactionId
    });
    if (notificationError) {
      console.error("Offerwall completion notification error:", notificationError.message);
    }
  }

  return new NextResponse("OK", { status: 200 });
}

export async function GET(request) {
  return handle(request.nextUrl.searchParams);
}

export async function POST(request) {
  const form = await request.formData();
  const params = new URLSearchParams();
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params.set(key, value);
  }
  return handle(params);
}
