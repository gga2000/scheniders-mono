import { NextResponse } from "next/server";
import { z } from "zod";
import { checkoutAnswer } from "@/lib/checkout-answer";
import { deliveryTimeSchema } from "@/lib/delivery-time";
import { governorateCodeSchema } from "@/lib/governorate-code";
import { memberCookie, orderGroupBasket, type GroupOrderAnswer } from "@/lib/group-basket";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  mark: z.string().min(1).max(20),
  customer_name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(1).max(32),
  address_details: z.string().trim().min(1).max(1000),
  governorate_code: governorateCodeSchema,
  delivery: deliveryTimeSchema.optional(),
  shown_total: z.number().finite().min(0),
  offers_shown: z.array(z.string().uuid()).max(20).optional(),
  coupon_code: z.string().trim().min(1).max(64).optional(),
  event_id: z.string().min(8).max(100),
});

/** Warm-up, as in /api/checkout/orders: the page calls it once somebody opens the order. */
export function GET(): NextResponse {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/**
 * POST /api/group-basket/order: one person of the basket this phone is in
 * orders it all. Answers as /api/checkout/orders does, plus 409 when the page
 * has something else to show first (`stale`).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." }, { status: 400 });
  }
  const body = parsed.data;
  try {
    const answer: GroupOrderAnswer = await orderGroupBasket(body.tenant_id, {
      mark: body.mark,
      name: body.customer_name,
      phone: body.phone,
      address: body.address_details,
      governorate: body.governorate_code,
      delivery: body.delivery,
      shownTotal: body.shown_total,
      offersShown: body.offers_shown,
      couponCode: body.coupon_code,
      eventId: body.event_id,
    });
    if (answer.kind === "stale") return NextResponse.json({ success: false, stale: answer.why }, { status: 409 });
    const res = await checkoutAnswer({ tenantId: body.tenant_id, governorate: body.governorate_code, items: answer.items }, answer.result);
    if (answer.result.success) res.cookies.set(memberCookie(body.tenant_id, null));
    return res;
  } catch (error) {
    console.error("[api/group-basket/order]", error);
    return NextResponse.json({ success: false, error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية." }, { status: 500 });
  }
}
