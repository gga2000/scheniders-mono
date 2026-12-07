// =====================================================================
// What happened to an offer on an order (offer_events)
// =====================================================================
// The Offers page counts shown / taken / declined from these rows. The
// storefront writes them with the service role (members only read), once
// per order, offer, placement and event: a reload or a double tap lands on
// the unique key and changes nothing. Counting is best effort, so a failed
// write is logged and never fails the shopper's order or tap.
// =====================================================================

import type { OfferPlacement, OfferSource } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

export interface OfferEvent {
  tenant_id: string;
  order_id: string;
  source: OfferSource;
  offer_id: string;
  product_id: string;
  placement: OfferPlacement;
  event: "shown" | "taken" | "declined";
  price: number | null;
}

export async function recordOfferEvents(svc: Svc, events: readonly OfferEvent[]): Promise<void> {
  if (events.length === 0) return;
  const { error } = await svc
    .from("offer_events")
    .upsert([...events], { onConflict: "order_id,offer_id,placement,event", ignoreDuplicates: true });
  if (error) console.error("[offer-events] write failed:", error.message, events[0]?.order_id);
}

/** Has the shopper's "no" to this order's main after-order offer been
 *  recorded? The last chance is only open after it. */
export async function mainOfferDeclined(svc: Svc, orderId: string, offerId: string): Promise<boolean> {
  const { data, error } = await svc
    .from("offer_events")
    .select("id")
    .eq("order_id", orderId)
    .eq("offer_id", offerId)
    .eq("placement", "after_order")
    .eq("event", "declined")
    .maybeSingle();
  if (error) {
    console.error("[offer-events] read failed:", error.message, orderId);
    return false;
  }
  return data !== null;
}
