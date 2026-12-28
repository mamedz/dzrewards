import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { processPostback } from "../../../lib/offerwall-postback.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(params) {
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secret = process.env.OFFERWALL_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!publicKey || !secret || !supabaseUrl || !serviceRoleKey) {
    console.error("Offerwall callback environment is not configured.");
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { status, body } = await processPostback(params, {
    publicKey,
    secret,
    fetch,
    rpc: (name, args) => supabase.rpc(name, args),
    track: async ({ userId, transactionId, offerName, offerId, goalId, status, points }) => {
      if (status === "credited") {
        const { data: pending } = await supabase.from("offer_completion_tracking")
          .select("id").eq("user_id", userId).eq("provider", "gg")
          .eq("offer_name", offerName).eq("status", "pending")
          .eq("offer_id", offerId || "")
          .order("started_at", { ascending: false }).limit(1).maybeSingle();
        const payload = {
          user_id: userId, provider: "gg", offer_id: offerId || null, goal_id: goalId || null, transaction_id: transactionId,
          offer_name: offerName, status: "completed", points: points || 0, confirmed_at: new Date().toISOString()
        };
        const result = pending
          ? await supabase.from("offer_completion_tracking").update(payload).eq("id", pending.id)
          : await supabase.from("offer_completion_tracking").upsert(payload, { onConflict: "provider,transaction_id" });
        if (result.error) throw result.error;
      } else {
        const { error } = await supabase.from("offer_completion_tracking")
          .update({ status: "reversed", updated_at: new Date().toISOString() })
          .eq("provider", "gg").eq("transaction_id", transactionId);
        if (error) throw error;
      }
    }
  });

  return typeof body === "string"
    ? new NextResponse(body, { status })
    : NextResponse.json(body, { status });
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
