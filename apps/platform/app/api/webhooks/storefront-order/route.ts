import { parseTenantAllowlist } from "@/lib/tenant-allowlist";
import { NextResponse } from "next/server";
import { verifyQstashCallback } from "@/lib/qstash-verify";
import { z } from "zod";
import { env } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { triggerImmediateConfirmation } from "@/lib/whatsapp-dispatcher";
import { sendNewOrderAlertToStaff } from "@/lib/staff-alerts";
import {
    storefrontConfirmationVerdict,
    storefrontOrderGateRowSchema,
} from "@/lib/storefront-order-confirmation";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { consumeRateLimit } from "@/lib/rate-limit";
import { flagOrderForWhatsAppFailure } from "@/lib/whatsapp-error-handler";
import type { Order } from "@/types/order";
import { withFailureReport } from "@/lib/job-monitor";
import { basketIdOfKey } from "@scheniders/shared/basket-link";

export const dynamic = "force-dynamic";
// The Interakt client retries (1s, 2s) for the primary, the secondary phone
// and every staff number. A timeout after the claim would lose the send, so
// leave room.
export const maxDuration = 60;

const LOG = "[storefront-order]";

// Instant confirmations per store per 10 minutes. The busiest real store does
// about 45 orders a day; 30 in ten minutes only happens in a flood.
const STORE_CONFIRM_BURST_LIMIT = 30;
const STORE_CONFIRM_BURST_WINDOW_SECONDS = 600;
// Instant confirmations per store per day. The busiest real store day so far
// sent 33 (2026-11-08 query), so 200 is ~6x headroom while bounding what a
// slow, steady fake-order drip under the burst cap can spend.
const STORE_CONFIRM_DAILY_LIMIT = 200;
const STORE_CONFIRM_DAILY_WINDOW_SECONDS = 86_400;

const deliverySchema = z.object({ order_id: z.string().uuid() });

/**
 * QStash delivery: the instant WhatsApp confirmation for a storefront order.
 *
 * The storefront publishes `{ order_id }` after create_order_atomic inserts a
 * NEW order (never a replay, never a draft-view test). Nothing else in the
 * message is trusted: the order is re-read with the service role, the tenant
 * comes from that row, and every gate is checked here (source, is_test,
 * deleted, status, the STOREFRONT_WA_CONFIRM_TENANT_IDS allowlist, one send
 * per order).
 *
 * QStash delivers at least once, so the send is claimed with a conditional
 * UPDATE on orders.confirmation_dispatched_at. Only the delivery that flips it
 * from NULL sends. Then the same two calls the Lightfunnels webhook makes:
 * triggerImmediateConfirmation (unchanged: it honours whatsapp_auto_send,
 * logs to whatsapp_logs, mirrors to the secondary phone, flags a failed send
 * for staff and marks the order contacted), then the staff new-order alert.
 *
 * An order made from a basket the team sent (/b/<code>, known by its order
 * key) gets the staff alert alone: the customer agreed to it in the chat.
 *
 * 401 bad or missing signature · 400 malformed message · 500 a read or claim
 * failure QStash should retry (a read that failed after the claim gives the
 * claim back first; a send that may have gone out never does) · 200 for
 * everything decided (sent or
 * deliberately skipped), so QStash stops.
 */
async function handlePost(request: Request): Promise<NextResponse> {
    const currentSigningKey = env.QSTASH_CURRENT_SIGNING_KEY;
    const nextSigningKey = env.QSTASH_NEXT_SIGNING_KEY;
    if (!currentSigningKey || !nextSigningKey) {
        console.error(`${LOG} QStash signing keys not configured`);
        return NextResponse.json({ error: "QStash signing keys not configured" }, { status: 401 });
    }

    const rawBody = await request.text();
    const signature = request.headers.get("upstash-signature") ?? "";
    try {
        await verifyQstashCallback({ currentSigningKey, nextSigningKey, signature, body: rawBody, requestUrl: request.url });
    } catch (verifyErr) {
        console.error(`${LOG} Invalid QStash signature:`, verifyErr);
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let message: unknown;
    try {
        message = JSON.parse(rawBody);
    } catch (parseErr) {
        console.error(`${LOG} signed body is not valid JSON:`, parseErr);
        return NextResponse.json({ error: "Body is not valid JSON" }, { status: 400 });
    }
    const parsed = deliverySchema.safeParse(message);
    if (!parsed.success) {
        console.error(`${LOG} signed message is not { order_id: uuid }:`, parsed.error.issues);
        return NextResponse.json({ error: "Expected { order_id: uuid }" }, { status: 400 });
    }
    const orderId = parsed.data.order_id;

    // The full row minus the margin columns (orders-select-guard.test.ts):
    // the confirmation and the staff alert never read margin, and
    // ORDER_READ_COLUMNS carries confirmation_dispatched_at for the gate.
    const db = createSupabaseServiceClient();
    const { data: row, error: readErr } = await db
        .from("orders")
        .select(ORDER_READ_COLUMNS)
        .eq("id", orderId)
        .maybeSingle();
    if (readErr) {
        console.error(`${LOG} order ${orderId}: read failed:`, readErr);
        return NextResponse.json({ error: "Order read failed" }, { status: 500 });
    }
    if (!row) {
        console.log(`${LOG} order ${orderId}: skipped (not_found)`);
        return NextResponse.json({ skipped: "not_found" });
    }

    const gateRow = storefrontOrderGateRowSchema.safeParse(row);
    if (!gateRow.success) {
        console.error(`${LOG} order ${orderId}: row lacks the columns this webhook needs:`, gateRow.error.issues);
        return NextResponse.json({ error: "Order row shape not recognised" }, { status: 500 });
    }

    if (basketIdOfKey(row.idempotency_key ?? "") !== null) {
        const { tenant_id: tenantId, is_test, deleted_at } = gateRow.data;
        if (!tenantId || is_test !== false || deleted_at !== null) {
            console.log(`${LOG} order ${orderId}: skipped (basket_order)`);
            return NextResponse.json({ skipped: "basket_order" });
        }
        await alertStaff(row, tenantId);
        return NextResponse.json({ alerted: true });
    }

    const verdict = storefrontConfirmationVerdict(
        gateRow.data,
        parseTenantAllowlist(env.STOREFRONT_WA_CONFIRM_TENANT_IDS),
    );
    if (!verdict.send) {
        console.log(`${LOG} order ${orderId}: skipped (${verdict.reason})`);
        return NextResponse.json({ skipped: verdict.reason });
    }

    // A burst of orders far above any real store's pace is a fake-order
    // flood: each one would send paid WhatsApp to a number the attacker
    // picked. Past either cap the order still lands for staff, unsent.
    // When the limiter cannot answer, nothing is claimed and QStash is asked
    // to retry: a paid send waits rather than going out unmetered.
    const caps = [
        { name: "store_burst", key: `wa-confirm:${verdict.tenantId}`, limit: STORE_CONFIRM_BURST_LIMIT, window: STORE_CONFIRM_BURST_WINDOW_SECONDS },
        { name: "store_daily", key: `wa-confirm-day:${verdict.tenantId}`, limit: STORE_CONFIRM_DAILY_LIMIT, window: STORE_CONFIRM_DAILY_WINDOW_SECONDS },
    ] as const;
    for (const cap of caps) {
        const result = await consumeRateLimit(cap.key, cap.limit, cap.window);
        if (result.error) {
            console.error(`${LOG} order ${orderId}: ${cap.name} limiter unavailable, retry later: ${result.error}`);
            return NextResponse.json({ error: "Rate limiter unavailable" }, { status: 503 });
        }
        if (!result.allowed) {
            console.warn(`${LOG} order ${orderId}: skipped (${cap.name}) tenant=${verdict.tenantId}`);
            // Staff see the order was not confirmed by WhatsApp ("send limit
            // hit" on the card), instead of it waiting silently.
            await flagOrderForWhatsAppFailure(
                orderId,
                { success: false, statusCode: 429, error: `rate limit: ${cap.name}` },
                row.order_id ?? orderId,
                gateRow.data.phone ?? "",
            );
            return NextResponse.json({ skipped: cap.name });
        }
    }

    // The claim repeats the gates, so a row that changed between the read and
    // this write (staff moved it on, deleted it, another delivery claimed it)
    // matches nothing and nothing is sent.
    const claimedAt = new Date().toISOString();
    const { data: claimed, error: claimErr } = await db
        .from("orders")
        .update({ confirmation_dispatched_at: claimedAt })
        .eq("id", orderId)
        .eq("tenant_id", verdict.tenantId)
        .eq("source", "storefront")
        .eq("is_test", false)
        .eq("status", "new")
        .is("deleted_at", null)
        .is("confirmation_dispatched_at", null)
        .select("id");
    if (claimErr) {
        console.error(`${LOG} order ${orderId}: claim failed:`, claimErr);
        return NextResponse.json({ error: "Claim failed" }, { status: 500 });
    }
    if (!claimed || claimed.length === 0) {
        console.log(`${LOG} order ${orderId}: skipped (claimed_elsewhere)`);
        return NextResponse.json({ skipped: "claimed_elsewhere" });
    }

    const order: Order = row;
    const confirmation = await triggerImmediateConfirmation(order.id, order.phone);
    if (confirmation.retry || confirmation.skipped) {
        // Nothing was sent. Give the claim back (only this delivery's own): a
        // shop that confirms by hand can send at once. After an error QStash
        // delivers again, and the staff alert goes with the delivery that gets
        // through. The dispatcher's flag stays for staff if every retry fails,
        // and a later successful send clears it.
        const { error: releaseErr } = await db
            .from("orders")
            .update({ confirmation_dispatched_at: null })
            .eq("id", orderId)
            .eq("tenant_id", verdict.tenantId)
            .eq("confirmation_dispatched_at", claimedAt);
        if (!releaseErr && confirmation.retry) {
            return NextResponse.json({ error: "Confirmation not sent, retry" }, { status: 500 });
        }
        // Still claimed after a failed release, so a retry would send nothing: alert staff now instead.
        if (releaseErr) console.error(`${LOG} order ${orderId}: claim not released:`, releaseErr);
    }

    await alertStaff(order, verdict.tenantId);
    return NextResponse.json({ dispatched: true });
}

/** Isolated from the customer send, as in the Lightfunnels webhook: a
 *  staff-alert failure must not affect the confirmation. */
async function alertStaff(order: Order, tenantId: string): Promise<void> {
    try {
        await sendNewOrderAlertToStaff(order, tenantId);
    } catch (alertErr) {
        console.error(`${LOG} order ${order.id}: staff alert fanout failed:`, alertErr);
    }
}

export const POST = withFailureReport("webhook-storefront-order", handlePost);
