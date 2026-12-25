// =====================================================================
// What the tracker may say of an order beside the stage the lookup gave
// =====================================================================
// lookup_order and lookup_orders_by_phone prove which orders a shopper may
// see and name each one's stage as a sale's. Three more facts decide which
// words are true of it: whether the platform sent its WhatsApp confirmation,
// whether it is a return (the courier comes to take, not to bring), and
// which way cash goes at the door. The amounts are read here and stay here.
// =====================================================================

import { doorCash, stageForReturn, type CustomerOrderStage, type DoorCash } from "@scheniders/shared";
import { SendLogReadError, confirmationsSent } from "@/lib/order-confirmation-sent";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

export interface TrackedOrderFacts {
  /** The platform logged the order's WhatsApp confirmation as sent. */
  confirmationSent: boolean;
  /** A return's own stage; null for a sale, whose stage the lookup gave. */
  returnStage: CustomerOrderStage | null;
  doorCash: DoorCash;
}

/** Those whose confirmation went out. A send log that cannot be read says
 *  "not sent": the tracker then names no channel, which is true either way. */
async function sentOrNone(svc: Svc, tenantId: string, orderIds: readonly string[]): Promise<ReadonlySet<string>> {
  try {
    return await confirmationsSent(svc, tenantId, orderIds);
  } catch (e) {
    if (!(e instanceof SendLogReadError)) throw e;
    console.error("[tracked-order-facts] confirmation sent", e.message);
    return new Set();
  }
}

/**
 * The facts of the orders the lookup returned, by order number. Scoped to
 * the tenant, and to orders the lookup already proved the shopper may see.
 * An order that cannot be read has no entry: tracking still answers, with
 * the lookup's own stage.
 */
export async function trackedOrderFacts(
  svc: Svc,
  tenantId: string,
  orderNumbers: readonly string[],
): Promise<ReadonlyMap<string, TrackedOrderFacts>> {
  if (orderNumbers.length === 0) return new Map();
  const { data, error } = await svc
    .from("orders")
    .select("id, order_id, status, is_return, is_replacement, price, delivery_fee, payment_status, is_gift, payer")
    .eq("tenant_id", tenantId)
    .in("order_id", [...orderNumbers])
    .is("deleted_at", null);
  if (error) {
    console.error("[tracked-order-facts] orders", error.message);
    return new Map();
  }
  const sent = await sentOrNone(svc, tenantId, data.map((order) => order.id));
  return new Map(
    data.map((order) => [
      order.order_id,
      {
        confirmationSent: sent.has(order.id),
        returnStage: order.is_return ? stageForReturn(order.status) : null,
        doorCash: doorCash(order),
      },
    ]),
  );
}
