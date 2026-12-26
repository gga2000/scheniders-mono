// =====================================================================
// Instant WhatsApp confirmation: the storefront's half
// =====================================================================
// A storefront order gets the same instant `cod_order_confirm` WhatsApp that
// a Lightfunnels order gets. The storefront never talks to Interakt. It hands
// the NEW order's id to QStash, which delivers it (signed, retried) to the
// platform's POST /api/webhooks/storefront-order. That endpoint re-reads the
// order, takes the tenant from the row and makes every other decision
// (source, is_test, status, tenant allowlist, one send per order).
//
// Only the id travels. submitCheckout calls this for an order that call
// created: never a replay, never a draft-view test order. The upsell route
// calls it again when the shopper ends the deal step early (below). An order
// made from a basket the team sent takes the same road, for the team's alert
// only (queueTeamAlert).
//
// The publish runs in next/server `after`, once the buyer has their answer,
// so a slow or failing queue never delays or fails the order. A publish that
// fails is logged with the order id, and the order is flagged for staff
// (needs_attention plus a `whatsapp_*` reason, which the order card shows as
// «فشل واتساب»; a later successful send clears it) so someone confirms it by
// hand.
//
// One wait: when the order can be offered the merchant's post-purchase deal
// (lib/post-purchase-deals), the checkout holds the message until that
// deal's window has closed (`holdSeconds`). The platform marks a
// confirmed-to order `contacted`, and the thank-you page may only add to an
// order that is still `new`, so an instant send would close the deal within
// seconds and quote the total from before the shopper said yes. QStash holds
// the message (`delay`); the platform re-reads the order on delivery, so the
// message quotes the final total. When the shopper answers sooner (a yes, or
// the final no), the upsell route queues a second, immediate message
// (`dealSettled`); whichever arrives first sends, and the platform's
// one-send claim (orders.confirmation_dispatched_at) turns the other into a
// no-op. The platform sends the staff new-order alert from the same
// delivery, so it waits too: on purpose, since a call to the shopper that
// confirms the order mid-deal would move it off `new` and close the deal,
// and the alert then lists the add-on.
//
// Server-only: it reads server env (QSTASH_TOKEN, QSTASH_URL,
// STOREFRONT_ORDER_WEBHOOK_URL, never NEXT_PUBLIC_) and uses the service role.
// =====================================================================

import { after } from "next/server";
import { Client } from "@upstash/qstash";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

/** Mirrors the platform's whatsapp_* attention reasons
 *  (apps/platform/lib/whatsapp-error-handler.ts): the confirmation was never
 *  handed to the queue, so nobody but staff will confirm this order. */
export const CONFIRMATION_NOT_QUEUED_REASON = "whatsapp_confirmation_not_queued";

/** QStash's own delivery retries to the platform endpoint. That endpoint
 *  answers 500 only for a read or claim failure worth retrying. */
const DELIVERY_RETRIES = 3;

const queueEnvSchema = z.object({
  QSTASH_TOKEN: z.string().min(1),
  QSTASH_URL: z.string().url(),
  STOREFRONT_ORDER_WEBHOOK_URL: z.string().url(),
});

interface QueueConfig {
  token: string;
  baseUrl: string;
  endpointUrl: string;
}

export interface QueuedOrder {
  /** orders.id (uuid) of the order this checkout call created. */
  id: string;
  /** The tenant the checkout resolved, used only to scope the failure flag.
   *  The platform takes the tenant from the order row, never from here. */
  tenantId: string;
}

export interface ConfirmationTiming {
  /** Seconds QStash holds the message: the deal window, or 0 for now. */
  holdSeconds: number;
  /** The early send after the shopper answered the deal. It has its own
   *  deduplication id, so QStash does not drop it as a copy of the held
   *  message. */
  dealSettled?: boolean;
}

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function queueConfig(): { ok: true; config: QueueConfig } | { ok: false; problem: string } {
  const parsed = queueEnvSchema.safeParse({
    QSTASH_TOKEN: readEnv("QSTASH_TOKEN"),
    QSTASH_URL: readEnv("QSTASH_URL"),
    STOREFRONT_ORDER_WEBHOOK_URL: readEnv("STOREFRONT_ORDER_WEBHOOK_URL"),
  });
  if (!parsed.success) {
    return { ok: false, problem: parsed.error.issues.map((i) => i.path.join(".")).join(", ") };
  }
  return {
    ok: true,
    config: {
      token: parsed.data.QSTASH_TOKEN,
      baseUrl: parsed.data.QSTASH_URL,
      endpointUrl: parsed.data.STOREFRONT_ORDER_WEBHOOK_URL,
    },
  };
}

/**
 * Queue the instant WhatsApp confirmation for an order this checkout call
 * just created. Never throws, never delays the response.
 *
 * Without a queue configured, this logs and returns. It does not flag the
 * order: the storefront cannot see the platform's tenant allowlist, so a flag
 * would mark orders «فشل واتساب» for tenants that were never meant to get a
 * message.
 */
export function queueOrderConfirmation(order: QueuedOrder, timing: ConfirmationTiming): void {
  const cfg = queueConfig();
  if (!cfg.ok) {
    console.error(
      `[order-confirmation] order ${order.id}: WhatsApp confirmation not queued, storefront env missing or invalid: ${cfg.problem}`,
    );
    return;
  }
  after(() => publishOrderConfirmation(order, timing, cfg.config));
}

/**
 * An order made from a basket the team sent (/b/<code>): the platform sends
 * the team its new-order alert and the customer nothing, because they agreed
 * to the order in the chat. Never throws, never delays the response. An alert
 * that cannot be queued is only logged: the order rings in the merchant app
 * all the same.
 */
export function queueTeamAlert(orderId: string): void {
  const cfg = queueConfig();
  if (!cfg.ok) {
    console.error(`[order-confirmation] order ${orderId}: team alert not queued, storefront env missing or invalid: ${cfg.problem}`);
    return;
  }
  after(async () => {
    try {
      await publish(cfg.config, orderId, { holdSeconds: 0, deduplicationId: `basket-order-alert-${orderId}` });
    } catch (err) {
      console.error(`[order-confirmation] order ${orderId}: team alert could not be queued:`, err);
    }
  });
}

async function publish(
  config: QueueConfig,
  orderId: string,
  { holdSeconds, deduplicationId }: { holdSeconds: number; deduplicationId: string },
): Promise<void> {
  await new Client({ token: config.token, baseUrl: config.baseUrl }).publishJSON({
    url: config.endpointUrl,
    body: { order_id: orderId },
    retries: DELIVERY_RETRIES,
    ...(holdSeconds > 0 ? { delay: holdSeconds } : {}),
    // One message per order and kind, even if a caller ever repeated one.
    deduplicationId,
  });
}

async function publishOrderConfirmation(
  order: QueuedOrder,
  timing: ConfirmationTiming,
  config: QueueConfig,
): Promise<void> {
  try {
    await publish(config, order.id, {
      holdSeconds: timing.holdSeconds,
      deduplicationId: `storefront-order-confirmation-${order.id}${timing.dealSettled ? "-deal-settled" : ""}`,
    });
  } catch (err) {
    console.error(`[order-confirmation] order ${order.id}: WhatsApp confirmation could not be queued:`, err);
    // A failed early send after a deal is not a lost confirmation: the held
    // message is still queued and goes when the deal closes.
    if (!timing.dealSettled) await flagConfirmationNotQueued(order);
  }
}

/** The platform's flagOrderForWhatsAppFailure merge (read, union, write),
 *  scoped to the order's tenant. That helper is platform-only and takes an
 *  Interakt send result this path never has. */
async function flagConfirmationNotQueued(order: QueuedOrder): Promise<void> {
  const supabase = createSupabaseServiceClient();
  const { data: current, error: readErr } = await supabase
    .from("orders")
    .select("attention_reasons")
    .eq("id", order.id)
    .eq("tenant_id", order.tenantId)
    .maybeSingle();
  if (readErr || !current) {
    console.error(
      `[order-confirmation] order ${order.id}: could not flag the unqueued WhatsApp confirmation for staff:`,
      readErr ?? "order not found in its tenant",
    );
    return;
  }
  const reasons = [...new Set([...(current.attention_reasons ?? []), CONFIRMATION_NOT_QUEUED_REASON])];
  const { error: flagErr } = await supabase
    .from("orders")
    .update({ needs_attention: true, attention_reasons: reasons })
    .eq("id", order.id)
    .eq("tenant_id", order.tenantId);
  if (flagErr) {
    console.error(`[order-confirmation] order ${order.id}: could not flag the unqueued WhatsApp confirmation for staff:`, flagErr);
  }
}
