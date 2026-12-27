import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeEqualHex(a, b) {
  if (!/^[a-f0-9]{32}$/i.test(a) || !/^[a-f0-9]{32}$/i.test(b)) return false;
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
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

    if (!subId || !transId || !rewardText || !signature) {
      return new Response("missing parameters", { status: 400 });
    }

    const expected = createHash("md5").update(subId + transId + rewardText + secret, "utf8").digest("hex");
    if (!safeEqualHex(expected, signature)) {
      return new Response("invalid signature", { status: 403 });
    }

    // Dashboard test callbacks may use synthetic IDs. A valid test callback
    // must never credit or debit a real wallet.
    if (params.get("debug") === "1" || params.get("test") === "1" || !UUID_RE.test(subId)) {
      return new Response("ok", { status: 200 });
    }

    if (!/^[1-2]$/.test(status)) return new Response("unsupported status", { status: 400 });
    if (!/^\d{1,10}(?:\.0+)?$/.test(rewardText)) {
      return new Response("invalid reward", { status: 400 });
    }
    const rewardNumber = Number(rewardText);
    if (!Number.isSafeInteger(rewardNumber) || rewardNumber <= 0 || rewardNumber > 2147483647) {
      return new Response("invalid reward", { status: 400 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await supabase.rpc("process_offerwall_postback", {
      p_user_id: subId,
      p_transaction_id: "offerwallme:" + transId,
      p_status: status === "2" ? "reversed" : "credited",
      p_amount: rewardNumber,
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
    return new Response("ok", { status: 200 });
  } catch (error) {
    console.error("Offerwall.me postback error:", error?.message || error);
    return new Response("postback error", { status: 500 });
  }
}

export async function GET() {
  return new Response("Offerwall.me postback endpoint", { status: 200 });
}
