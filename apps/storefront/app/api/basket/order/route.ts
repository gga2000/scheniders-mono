import { NextResponse } from "next/server";
import { basketOrderRequestSchema, placeBasketOrder, type BasketOrderAnswer } from "@/lib/basket-order";
import { grantOrderPage } from "@/lib/order-page";
import { rememberOrdered } from "@/lib/ordered-before";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Warm-up, as in /api/checkout/orders: the basket's page calls it once it is
 *  on the screen, so the order lands on a route that is already loaded. */
export function GET(): NextResponse {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/**
 * POST /api/basket/order: «اطلبها» on a basket the team sent (/b/<code>).
 * 200 ordered; 409 the page has something else to show first (`stale`); 422
 * anything the customer acts on; 429 too many; 500 the database did not
 * answer, so the same request may be sent once more.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const body = basketOrderRequestSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ success: false, error: "معلومات الطلب مو صحيحة. راجعها وجرّب مرة ثانية." }, { status: 400 });
  }
  let answer: BasketOrderAnswer;
  try {
    answer = await placeBasketOrder(body.data, req.headers);
  } catch (error) {
    console.error("[api/basket/order]", error);
    return NextResponse.json({ success: false, error: "ما كدرنا نسجّل طلبك. جرّب مرة ثانية." }, { status: 500 });
  }

  switch (answer.kind) {
    case "placed": {
      const { id, number, total, deliveryFee } = answer.order;
      const res = NextResponse.json({ success: true, orderId: id, orderNumber: number, total, deliveryFee });
      rememberOrdered(res, body.data.governorate_code);
      // The link can be passed on: a name or a number the team typed stays
      // hidden on the order's page too.
      await grantOrderPage(res, { tenantId: body.data.tenant_id, orderId: id, level: answer.wroteItAll ? "full" : "view" });
      return res;
    }
    case "repeat":
      return NextResponse.json({ success: true, duplicate: true });
    case "stale":
      return NextResponse.json({ success: false, stale: answer.why }, { status: 409 });
    case "refused": {
      const { error, paused, storeWhatsapp, retryAfterSeconds } = answer;
      return NextResponse.json(
        { success: false, error, paused, storeWhatsapp },
        retryAfterSeconds === undefined ? { status: 422 } : { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
      );
    }
  }
}
