// =====================================================================
// Which offers priced a store order (order_offers)
// =====================================================================
// The checkout marks each new order with the offer builder's offers that
// lowered it, and how much each saved the shopper: a plain price offer on a
// product, a conditional offer on the basket, a delivery offer on the fee.
// The builder's results read these rows with the order's status. A discount
// code's use is already recorded with the order (create_storefront_order);
// here it gets what the code itself took off, since the order row only keeps
// the sum of every discount. Both writes are best effort, after the order is
// placed: a failed one is logged and never fails the shopper's order.
// =====================================================================

import type { OfferBasketDiscount } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

export type OrderOfferKind = "price" | "basket" | "delivery";

export interface OrderOfferRow {
  tenant_id: string;
  order_id: string;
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
export function orderOfferRows(
  tenantId: string,
  orderId: string,
  priced: {
    lines: ReadonlyArray<LineOfferHit | null>;
    basket: OfferBasketDiscount;
    delivery: { offerId: string | null; saved: number };
  },
): OrderOfferRow[] {
  const sums = new Map<string, { offerId: string; kind: OrderOfferKind; saved: number }>();
  const add = (offerId: string, kind: OrderOfferKind, saved: number): void => {
    if (!(saved > 0)) return;
    const key = `${kind}:${offerId}`;
    const row = sums.get(key) ?? { offerId, kind, saved: 0 };
    row.saved += Math.round(saved);
    sums.set(key, row);
  };
  for (const hit of priced.lines) if (hit) add(hit.offerId, "price", hit.perUnit * hit.quantity);
  for (const part of priced.basket.parts) add(part.offerId, "basket", part.saved);
  if (priced.delivery.offerId) add(priced.delivery.offerId, "delivery", priced.delivery.saved);
  return [...sums.values()].map((r) => ({
    tenant_id: tenantId,
    order_id: orderId,
    offer_id: r.offerId,
    kind: r.kind,
    saved_iqd: r.saved,
  }));
}

export async function recordOrderOffers(svc: Svc, rows: readonly OrderOfferRow[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await svc
    .from("order_offers")
    .upsert([...rows], { onConflict: "order_id,offer_id,kind", ignoreDuplicates: true });
  if (error) console.error("[order-offers] write failed:", error.message, rows[0]?.order_id);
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
