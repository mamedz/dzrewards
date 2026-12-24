import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// DZ Rewards conversion: 1 USD = 10,000 points.
const POINTS_PER_USD = 10_000;
const MAX_WALLET_TRANSACTION_POINTS = 2_147_483_647;

function getValue(params, ...names) {
  for (const name of names) {
    const value = params.get(name);
    if (value !== null && value !== "") return value;
  }
  return "";
}

function validSignature(userId, transactionId, amount, signature, secret) {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${userId}:${transactionId}:${amount}`, "utf8")
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// Convert a USD decimal string to integer points without floating-point rounding.
function usdToPoints(amountText) {
  const match = amountText.match(/^(-?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/);
  if (!match) return null;

  const sign = match[1] === "-" ? -1n : 1n;
  const wholeText = match[2] || "0";
  const fractionText = match[3] ?? match[4] ?? "";

  // More than four meaningful decimal places cannot map to whole points.
  if (fractionText.length > 4 && /[1-9]/.test(fractionText.slice(4))) return null;

  const fraction = (fractionText.slice(0, 4) + "0000").slice(0, 4);
  const points = (BigInt(wholeText) * BigInt(POINTS_PER_USD) + BigInt(fraction || "0")) * sign;

  if (points === 0n || points > BigInt(MAX_WALLET_TRANSACTION_POINTS) ||
      points < -BigInt(MAX_WALLET_TRANSACTION_POINTS)) return null;

  return Number(points);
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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  if (!validSignature(userId, transactionId, amountText, signature, secret)) {
    return new NextResponse("FORBIDDEN", { status: 403 });
  }

  // Signed dashboard test callbacks must never change a user's balance.
  if (test === "1" || test === "true") return new NextResponse("OK", { status: 200 });

  if (status !== "credited" && status !== "reversed") {
    return NextResponse.json({ error: "Unsupported status" }, { status: 400 });
  }

  const signedPoints = usdToPoints(amountText);
  if (signedPoints === null ||
      (status === "credited" && signedPoints <= 0) ||
      (status === "reversed" && signedPoints >= 0)) {
    return NextResponse.json({
      error: "Amount is invalid, does not match postback status, or cannot be represented as whole points"
    }, { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data, error } = await supabase.rpc("process_offerwall_postback", {
    p_user_id: userId,
    p_transaction_id: transactionId,
    p_status: status,
    // SQL expects a positive integer point amount; reversals use the original credit amount.
    p_amount: Math.abs(signedPoints),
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
