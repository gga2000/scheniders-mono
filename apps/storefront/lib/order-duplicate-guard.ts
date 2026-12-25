// =====================================================================
// Storefront soft duplicate guard — the TypeScript half
// =====================================================================
// create_storefront_order returns an existing order instead of inserting
// when this tenant already has a live order from the same phone, placed
// inside the window, to the same governorate and with the same paid lines
// (product, variant, quantity). A shopper who corrects any of those gets the
// order they meant. LF baseline: 68 of 129 same-phone repeats within 48h landed
// inside 10 minutes; 34 orders were cancelled as duplicates.
// =====================================================================

import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** Minutes after an order during which the same phone sending the same
 *  order again is answered with that order (spec 2026-10-21 §2). */
export const DUPLICATE_ORDER_WINDOW_MINUTES = 10;

/** True when create_storefront_order answered with an order its duplicate
 *  guard matched — neither a new insert nor an idempotency replay. */
export function isDuplicateGuardRow(row: Record<string, unknown> | null): boolean {
  return row?.duplicate_guard === true;
}

/** Keeps on the first order that its repeat was stopped, so the merchant can
 *  see it on Home (fermi_caught) and in the order's own history. A failed
 *  write costs a line there, never the shopper's answer. Written as the
 *  system, so the history draws a machine and not a staff member. */
export async function recordStoppedRepeat(svc: Svc, tenantId: string, orderId: string): Promise<void> {
  const { error } = await svc
    .from("order_events")
    .insert({ tenant_id: tenantId, order_id: orderId, kind: "repeat_stopped", actor_name: "system" });
  if (error) console.error("[checkout] stopped repeat not recorded:", error.message, orderId);
}
