// =====================================================================
// Which offers priced a store order (order_offers)
// =====================================================================
// The checkout marks each new order with the offer builder's offers that
// lowered it, and how much each saved the shopper: a plain price offer on a
// product, a conditional offer on the basket, a delivery offer on the fee.
// The builder's results read these rows with the order's status. They travel
// with the order: create_storefront_order holds the offers' limits (first N
// orders, once per phone) under the store's order lock and writes the rows
// with the order, so a limit is never passed and an order never loses its
// mark. A discount code's use is recorded there too; here it gets what the
// code itself took off, since the order row only keeps the sum of every
// discount (best effort, after the order).
// =====================================================================

import type { OfferBasketDiscount } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

export type OrderOfferKind = "price" | "basket" | "delivery";

/** One row as create_storefront_order writes it with the order. */
export interface OrderOfferRow {
  offer_id: string;
  kind: OrderOfferKind;
  saved_iqd: number;
}

/** A plain price offer on one line: its offer and the IQD it took off one piece. */
export interface LineOfferHit {
  offerId: string;
  perUnit: number;
  quantity: number;
}

/** The rows for one order, one per offer and kind, savings summed. */
export function orderOfferRows(priced: {
  lines: ReadonlyArray<LineOfferHit | null>;
  basket: OfferBasketDiscount;
  delivery: { offerId: string | null; saved: number };
}): OrderOfferRow[] {
  const sums = new Map<string, OrderOfferRow>();
  const add = (offerId: string, kind: OrderOfferKind, saved: number): void => {
    if (!(saved > 0)) return;
    const key = `${kind}:${offerId}`;
    const row = sums.get(key) ?? { offer_id: offerId, kind, saved_iqd: 0 };
    row.saved_iqd += Math.round(saved);
    sums.set(key, row);
  };
  for (const hit of priced.lines) if (hit) add(hit.offerId, "price", hit.perUnit * hit.quantity);
  for (const part of priced.basket.parts) add(part.offerId, "basket", part.saved);
  if (priced.delivery.offerId) add(priced.delivery.offerId, "delivery", priced.delivery.saved);
  return [...sums.values()];
}

/** What a discount code took off its order, on the use the order recorded. */
export async function recordCodeSaving(
  svc: Svc,
  use: { tenantId: string; orderId: string; codeLower: string; saved: number },
): Promise<void> {
  const { error } = await svc
    .from("coupon_redemptions")
    .update({ saved_iqd: Math.max(0, Math.round(use.saved)) })
    .eq("tenant_id", use.tenantId)
    .eq("order_id", use.orderId)
    .eq("code_lower", use.codeLower);
  if (error) console.error("[order-offers] code saving write failed:", error.message, use.orderId);
}
