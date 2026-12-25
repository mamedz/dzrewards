import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const publicKey = process.env.OFFERWALL_PUBLIC_KEY;
  const secretKey = process.env.OFFERWALL_SECRET_KEY;
  if (!publicKey || !secretKey || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return new NextResponse("خدمة العروض غير مهيأة حالياً.", { status: 503 });
  }

  const url = new URL(request.url);
  const offerId = url.searchParams.get("offerId") || "";
  const expiresText = url.searchParams.get("expires") || "";
  const signature = url.searchParams.get("signature") || "";
  const expires = Number(expiresText);
  const now = Math.floor(Date.now() / 1000);

  if (!/^\d{1,12}$/.test(offerId) || !Number.isSafeInteger(Number(offerId)) ||
      !/^\d{10}$/.test(expiresText) || !Number.isSafeInteger(expires) ||
      expires < now || expires > now + 600 || !/^[a-f0-9]{64}$/i.test(signature)) {
    return new NextResponse("رابط العرض غير صالح أو انتهت صلاحيته. حدّث صفحة العروض.", { status: 403 });
  }

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  // A short-lived signature binds this launch to the user authenticated when the offer list was issued.
  // User id is included in the signature, not accepted from the browser query string.
  // Resolve the user from the signature by verifying candidate id is impossible without the id;
  // therefore the signed token includes a compact opaque payload in the next version.
  if (!token) {
    return new NextResponse("انتهت صلاحية رابط العرض. ارجع إلى صفحة العروض وافتحه مجدداً.", { status: 401 });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } }
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) return new NextResponse("يجب تسجيل الدخول مجدداً.", { status: 401 });

  const expected = createHmac("sha256", secretKey)
    .update(data.user.id + ":" + offerId + ":" + expires)
    .digest();
  const supplied = Buffer.from(signature, "hex");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new NextResponse("رابط العرض لا يخص هذا الحساب. افتح العرض من حسابك.", { status: 403 });
  }

  try {
    const offersUrl = new URL("https://offerwall.gg/api/v1/offers");
    offersUrl.searchParams.set("appId", publicKey);
    offersUrl.searchParams.set("userId", data.user.id);
    offersUrl.searchParams.set("limit", "50");
    offersUrl.searchParams.set("page", "1");
    const response = await fetch(offersUrl, {
      headers: { "X-Api-Key": secretKey, Accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json();
    if (!response.ok || payload?.success !== true) {
      return new NextResponse("تعذر التحقق من العرض حالياً. حاول مرة أخرى.", { status: 502 });
    }

    const offer = (payload?.data?.offers || []).find((item) => String(item.id) === offerId);
    if (!offer || typeof offer.clickUrl !== "string") {
      return new NextResponse("هذا العرض لم يعد متاحاً. حدّث قائمة العروض.", { status: 404 });
    }

    const clickUrl = new URL(offer.clickUrl);
    if (clickUrl.protocol !== "https:" || clickUrl.hostname !== "offerwall.gg" ||
        !clickUrl.pathname.startsWith("/wall/" + publicKey + "/click/")) {
      return new NextResponse("تعذر التحقق من رابط العرض.", { status: 502 });
    }

    return NextResponse.redirect(clickUrl, 302);
  } catch (error) {
    console.error("Offerwall click redirect failed:", error.message);
    return new NextResponse("حدث خطأ أثناء فتح العرض. حاول مجدداً.", { status: 502 });
  }
}
