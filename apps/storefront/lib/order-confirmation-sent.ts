// =====================================================================
// Did the shop's WhatsApp confirmation go out? The send log's answer
// =====================================================================
// The thank-you call card and the order tracker tell a shopper "we sent
// you a WhatsApp" only when the platform's dispatcher logged THIS order's
// confirmation as sent. An order's status cannot say it: the WhatsApp bot
// sets `contacted` when it sends, and staff set the same status by hand
// after a call. One read of the log, for both pages.
//
// Every read is scoped to the tenant AND to orders the caller already
// proved the shopper may see; only a yes or no per order leaves.
// =====================================================================

import { whatsappPurposeOf } from "@scheniders/shared/whatsapp-templates";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** The log or the orders could not be read: the answer is unknown. */
export class SendLogReadError extends Error {}

/** An order's sent messages are a handful (confirmation, reminder, offer,
 *  each to one or two numbers); this bounds the read per order without
 *  missing one. */
const SENT_LOGS_PER_ORDER = 50;

/**
 * The orders, of `orderIds` (orders.id), whose WhatsApp confirmation the
 * dispatcher logged as SENT for this tenant: Fermi's confirmation under any
 * name it had, or the shop's paid custom one. Throws SendLogReadError when
 * the log cannot be read.
 */
export async function confirmationsSent(
  svc: Svc,
  tenantId: string,
  orderIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (orderIds.length === 0) return new Set();
  const { data, error } = await svc
    .from("whatsapp_logs")
    .select("order_uuid, template_name")
    .in("order_uuid", [...orderIds])
    .eq("tenant_id", tenantId)
    .eq("direction", "outbound")
    .eq("status", "sent")
    .limit(SENT_LOGS_PER_ORDER * orderIds.length);
  if (error) throw new SendLogReadError(`send log read failed: ${error.message}`);
  const sent = new Set<string>();
  for (const row of data ?? []) {
    if (row.order_uuid && whatsappPurposeOf(row.template_name) === "confirmation") sent.add(row.order_uuid);
  }
  return sent;
}

/**
 * The same answer for orders known by their number (orders.order_id), as
 * the tracker's lookup returns them. Throws SendLogReadError when the
 * orders or the log cannot be read.
 */
export async function confirmationsSentByNumber(
  svc: Svc,
  tenantId: string,
  orderNumbers: readonly string[],
): Promise<ReadonlySet<string>> {
  if (orderNumbers.length === 0) return new Set();
  const { data, error } = await svc
    .from("orders")
    .select("id, order_id")
    .eq("tenant_id", tenantId)
    .in("order_id", [...orderNumbers])
    .is("deleted_at", null);
  if (error) throw new SendLogReadError(`order read failed: ${error.message}`);
  const numberOf = new Map((data ?? []).map((order) => [order.id, order.order_id]));
  const sent = await confirmationsSent(svc, tenantId, [...numberOf.keys()]);
  const numbers = new Set<string>();
  for (const id of sent) {
    const number = numberOf.get(id);
    if (number !== undefined) numbers.add(number);
  }
  return numbers;
}
