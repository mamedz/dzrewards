import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { processPostback } from "../../../lib/offerwall-postback.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(params) {
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secret = process.env.OFFERWALL_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || supabaseUrl.includes("preview.invalid")) {
    return NextResponse.json({ error: "المعالجة غير مفعّلة في المعاينة التجريبية." }, { status: 503 });
  }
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
    rpc: (name, args) => supabase.rpc(name, args)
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
