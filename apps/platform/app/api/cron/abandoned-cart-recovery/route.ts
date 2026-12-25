import { NextResponse } from "next/server";
import { requireCronAuth } from "@/lib/cron-auth";
import { verifyQstashCallback } from "@/lib/qstash-verify";
import { env } from "@/lib/env";
import { shopsWithFeature } from "@/lib/plan-gate";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import {
    CART_RECOVERY_TEMPLATE,
    sendCartRecoveryMessage,
    type CartRecoveryResult,
    type RecoverableCart,
} from "@/lib/abandoned-cart-sender";
import { resolveCartRecovery } from "@scheniders/shared";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sharedSenderAllows } from "@/lib/interakt";
import { AUTO_SEND_SETTINGS_KEY, parseAutoSendSettings } from "@/lib/auto-send-settings";
import { botSwitchedOff } from "@/lib/bot-switched-off";
import { isInsideWindow } from "@/lib/follow-up-window";
import type { AbandonedCartItem, StoreConfigV2 } from "@scheniders/shared";
import { CRON_MONITORS, withCronMonitor, withFailureReport } from "@/lib/job-monitor";
import { reportDeferredStores, storeBudget } from "@/lib/cron-budget";
import { writeOrReport } from "@/lib/write-or-report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Floor: never consider a cart younger than this. Each tenant's own delay (from
// its config) is applied on top, so this is just the cheapest pre-filter.
const MIN_DELAY_MINUTES = 5;
// Runs every 10 minutes (vercel.json), so a cart is nudged within 10 minutes of its delay.
const BATCH_SIZE = 50;
// Carts nudged per store per run, so every opted-in store gets a turn.
const PER_STORE_BATCH = 10;
// Carts read per store: more than are nudged, because some are taken up or given up.
const PER_STORE_READ = 50;
// A nudge more than a day after the latest possible delay (24 h) reaches a shopper who
// has moved on; such carts, and the backlog from before a store turned recovery on,
// are never sent.
const STALE_AFTER_MINUTES = 2 * 24 * 60;
// Owner decision 2026-10-27: an abandoned checkout nobody contacted for 14 days goes to the trash.
const CHECKOUT_EXPIRE_AFTER = "14 days";
// Consent on a capture is the shopper's claim (any caller can send the line),
// so a store's paid recovery sends are capped per day: a flood of fake phones
// costs at most this many messages, and a real store rarely has more.
const RECOVERY_SENDS_PER_STORE_PER_DAY = 40;
// A cart Interakt keeps refusing is given up after this many tries: every try
// takes one of the store's daily sends.
const MAX_TRIES_PER_CART = 3;

interface SweepResult {
    processed: number;
    sent: number;
    failed: number;
    /** Not sent because the store's daily budget is spent or the limiter is down. */
    skipped: number;
}

type RecoveryStore = { id: string; cfg: ReturnType<typeof resolveCartRecovery> };

type Db = ReturnType<typeof createSupabaseServiceClient>;

/** Whether the store sends now: its bot is not switched off, and it is inside the hours its order reminders keep. A store that never opened the bot's panel has no saved switch: turning cart recovery on was its choice. */
async function openNow(db: Db, tenantId: string, at: Date): Promise<boolean> {
    const { data, error } = await db
        .from("app_settings")
        .select("value")
        .eq("key", AUTO_SEND_SETTINGS_KEY)
        .eq("tenant_id", tenantId)
        .maybeSingle();
    if (error) throw new Error(error.message);
    const settings = parseAutoSendSettings(data?.value);
    if (data && (await botSwitchedOff(db, tenantId, settings))) return false;
    return isInsideWindow(at, settings.reminder_window);
}

/** The carts whose checkout order staff already took up (or trashed): no nudge for those. */
async function takenUp(db: Db, tenantId: string, orderIds: string[]): Promise<Set<string>> {
    if (orderIds.length === 0) return new Set();
    const { data, error } = await db.from("orders").select("id, status, deleted_at").eq("tenant_id", tenantId).in("id", orderIds);
    if (error) throw new Error(error.message);
    const waiting = new Set((data ?? []).filter((o) => o.status === "pending_checkout" && !o.deleted_at).map((o) => o.id));
    return new Set(orderIds.filter((id) => !waiting.has(id)));
}

/** How many times each cart's nudge was refused since `since`. */
async function refusedTries(db: Db, tenantId: string, since: string): Promise<Map<string, number>> {
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("cart_id:payload->>cart_id")
        .eq("tenant_id", tenantId)
        .eq("template_name", CART_RECOVERY_TEMPLATE)
        .eq("status", "failed")
        .gte("created_at", since);
    if (error) throw new Error(error.message);
    const tries = new Map<string, number>();
    for (const row of data ?? []) if (row.cart_id) tries.set(row.cart_id, (tries.get(row.cart_id) ?? 0) + 1);
    return tries;
}

/**
 * Sweep storefront phone captures (abandoned_carts) and send WhatsApp recovery nudges. Recovery is OPT-IN
 * per tenant: a cart is only nudged if its tenant enabled recovery AND the cart
 * has been idle past that tenant's configured delay. A cart is claimed
 * (reminded_at) before its send; a send Interakt refused releases the claim so
 * the next sweep retries it. Service role → bypasses RLS.
 *
 * One store's database error is collected in `storeErrors` and the next store
 * still gets its turn. Once `outOfTime` answers true no further cart is
 * claimed, so Vercel never ends the run between a claim and its send.
 */
async function sweepAbandonedCarts(outOfTime: () => boolean): Promise<SweepResult & { storeErrors: string[] }> {
    const db = createSupabaseServiceClient();
    const now = Date.now();

    // Recovery is opt-in, so only opted-in stores' carts are read: carts of stores
    // that never turned it on used to fill the batch and starve the ones that did.
    const { data: tenants, error: tenantsError } = await db
        .from("tenants")
        .select("id, store_config_v2")
        .eq("store_config_v2->commerce->cart_recovery->>enabled", "true");
    if (tenantsError) throw new Error(tenantsError.message);

    // Only stores that may use cart recovery (its plan, as set on the admin
    // app's plans page, or a try) and that can actually send (on the shared
    // number), each with its own delay, in a fresh order every run so no
    // store is always last.
    const allowed = await shopsWithFeature(db, (tenants ?? []).map((t) => (t as { id: string }).id), "carts.recovery");
    const stores: RecoveryStore[] = (tenants ?? [])
        .filter((t) => allowed.has((t as { id: string }).id))
        .map((t) => ({
            id: (t as { id: string }).id,
            cfg: resolveCartRecovery((t as { store_config_v2: StoreConfigV2 | null }).store_config_v2?.commerce?.cart_recovery),
        }))
        .filter((t) => t.cfg.enabled && sharedSenderAllows(t.id));
    for (let i = stores.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [stores[i], stores[j]] = [stores[j], stores[i]];
    }

    const tally: SweepResult = { processed: 0, sent: 0, failed: 0, skipped: 0 };
    const storeErrors: string[] = [];
    let reached = 0;
    // Each store reads its own due carts with its own small batch. One store's
    // flood of captures (consent is the shopper's claim) or its spent daily
    // budget can then only hold up that store, never another one.
    for (const store of stores) {
        if (tally.processed >= BATCH_SIZE) break;
        if (outOfTime()) {
            reportDeferredStores("abandoned-cart-recovery", stores.length - reached, stores.length);
            break;
        }
        reached += 1;
        try {
            await sweepStore(db, store, now, tally, outOfTime);
        } catch (err) {
            const message = err instanceof Error ? err.message : "unknown error";
            console.error(`[abandoned-cart-recovery] store ${store.id} not finished: ${message}`);
            storeErrors.push(`${store.id}: ${message}`);
        }
    }

    return { ...tally, storeErrors };
}

/** One store's due carts. Throws on a database error; `tally` keeps what was done before it. */
async function sweepStore(db: Db, store: RecoveryStore, now: number, tally: SweepResult, outOfTime: () => boolean): Promise<void> {
    if (!(await openNow(db, store.id, new Date(now)))) return;
    const staleCutoff = new Date(now - STALE_AFTER_MINUTES * 60_000).toISOString();
    const dueCutoff = new Date(now - Math.max(MIN_DELAY_MINUTES, store.cfg.delayMinutes) * 60_000).toISOString();
    const { data, error } = await db
        .from("abandoned_carts")
        .select("id, tenant_id, phone, items, subtotal_iqd, updated_at, order_id")
        .eq("tenant_id", store.id)
        .is("reminded_at", null)
        .is("recovered_at", null)
        // Consent: only a shopper who typed their phone with the consent line
        // on screen may get an automatic WhatsApp. A capture without it is a
        // lead for staff to call, never a send.
        .not("consent_at", "is", null)
        .lte("updated_at", dueCutoff)
        .gte("updated_at", staleCutoff)
        .order("updated_at", { ascending: true })
        .limit(PER_STORE_READ);
    if (error) throw new Error(error.message);

    const carts = (data ?? []) as Array<{
        id: string;
        tenant_id: string;
        phone: string;
        items: AbandonedCartItem[];
        subtotal_iqd: number;
        updated_at: string;
        order_id: string | null;
    }>;
    if (carts.length === 0) return;
    const taken = await takenUp(db, store.id, carts.flatMap((c) => (c.order_id ? [c.order_id] : [])));
    const tries = await refusedTries(db, store.id, staleCutoff);
    const due = carts
        .filter((c) => !(c.order_id && taken.has(c.order_id)) && (tries.get(c.id) ?? 0) < MAX_TRIES_PER_CART)
        .slice(0, Math.min(PER_STORE_BATCH, BATCH_SIZE - tally.processed));
    for (const c of due) {
        if (outOfTime()) return;
        tally.processed += 1;
        const budget = await consumeRateLimit(
            `cart-recovery:${store.id}`,
            RECOVERY_SENDS_PER_STORE_PER_DAY,
            86_400,
        );
        if (budget.error || !budget.allowed) {
            // Fail closed: a send costs money and reaches a stranger's phone.
            if (budget.error) console.error(`[abandoned-cart-recovery] limiter unavailable: ${budget.error}`);
            tally.skipped += 1;
            // This store is done for now; the rest of its carts wait.
            break;
        }

        const cart: RecoverableCart = {
            id: c.id,
            tenant_id: c.tenant_id,
            phone: c.phone,
            items: Array.isArray(c.items) ? c.items : [],
            subtotal_iqd: c.subtotal_iqd ?? 0,
        };
        // Claim before sending: stamping after the send let a failed stamp,
        // or Vercel killing the run between send and stamp, resend the
        // same paid message 10 minutes later. Only the run whose claim
        // lands may send.
        const { data: claimed, error: claimError } = await db
            .from("abandoned_carts")
            .update({ reminded_at: new Date().toISOString() })
            .eq("id", c.id)
            .is("reminded_at", null)
            .select("id");
        if (claimError) throw new Error(claimError.message);
        if (!claimed || claimed.length === 0) continue;

        const releaseClaim = () =>
            writeOrReport(
                db.from("abandoned_carts").update({ reminded_at: null }).eq("id", c.id),
                `claim release of cart ${c.id}`,
            );
        let result: CartRecoveryResult;
        try {
            result = await sendCartRecoveryMessage(cart);
        } catch (err) {
            // Only a database error before the message went out throws.
            await releaseClaim();
            throw err;
        }
        // Logged like every message we send: the delivery receipt finds
        // this row and charges the shop (a trial counts it). A cart is not
        // an order, so the row names none.
        const { error: logError } = await db.from("whatsapp_logs").insert({
            order_id: "",
            tenant_id: c.tenant_id,
            phone: c.phone,
            template_name: CART_RECOVERY_TEMPLATE,
            direction: "outbound",
            status: result.success ? "sent" : "failed",
            interakt_message_id: result.messageId ?? null,
            recipient_type: "customer",
            payload: { source: "cart-recovery", cart_id: c.id, error: result.error, statusCode: result.statusCode },
        });
        if (logError) console.error(`[abandoned-cart-recovery] cart ${c.id} send not logged: ${logError.message}`);
        if (result.success) {
            tally.sent += 1;
            continue;
        }
        tally.failed += 1;
        console.error(`[abandoned-cart-recovery] cart ${c.id} not sent: ${result.error ?? "unknown"}`);
        if (result.delivery === "unknown") continue; // may have reached the phone: keep the claim
        // Interakt refused it: nothing was sent, so the next run may try again.
        await releaseClaim();
    }
}

/** Abandoned checkouts (orders in pending_checkout) moved to the trash by this run, per reason. */
type CheckoutSweepResult = Record<string, number>;

/**
 * Move junk and stale abandoned checkouts to the 30-day trash. The rules
 * (bad phone, no location, untouched for EXPIRE_AFTER) live in
 * sweep_abandoned_carts so every caller applies the same ones.
 */
async function sweepAbandonedCheckouts(): Promise<CheckoutSweepResult> {
    const db = createSupabaseServiceClient();
    const { data, error } = await db.rpc("sweep_abandoned_carts", {
        _expire_after: CHECKOUT_EXPIRE_AFTER,
    });
    if (error) throw new Error(error.message);
    const removed: CheckoutSweepResult = {};
    for (const row of data ?? []) {
        removed[row.outcome] = (removed[row.outcome] ?? 0) + row.removed;
    }
    return removed;
}

async function runSweeps() {
    const outOfTime = storeBudget(maxDuration);
    const checkouts = await sweepAbandonedCheckouts();
    const reminders = await sweepAbandonedCarts(outOfTime);
    return { ...reminders, checkoutsRemoved: checkouts };
}

/**
 * A run where sends were attempted and none went out answers 500, so the
 * Sentry monitor goes red (a revoked Interakt key used to look like a quiet
 * night). So does a run where any store's carts could not be worked through.
 */
function sweepResponse(result: Awaited<ReturnType<typeof runSweeps>>): NextResponse {
    if (result.failed > 0 && result.sent === 0) {
        return NextResponse.json(
            { success: false, error: `All ${result.failed} recovery sends failed`, ...result },
            { status: 500 },
        );
    }
    if (result.storeErrors.length > 0) {
        return NextResponse.json(
            { success: false, error: `${result.storeErrors.length} stores not finished: ${result.storeErrors.slice(0, 3).join("; ")}`, ...result },
            { status: 500 },
        );
    }
    return NextResponse.json({ success: true, ...result });
}

async function runScheduled(request: Request): Promise<NextResponse> {
    const denied = requireCronAuth(request);
    if (denied) return denied;
    try {
        const result = await runSweeps();
        return sweepResponse(result);
    } catch (e) {
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "Sweep failed" },
            { status: 500 },
        );
    }
}

async function runQueued(request: Request): Promise<NextResponse> {
    const currentSigningKey = env.QSTASH_CURRENT_SIGNING_KEY;
    const nextSigningKey = env.QSTASH_NEXT_SIGNING_KEY;
    if (!currentSigningKey || !nextSigningKey) {
        return NextResponse.json(
            { error: "QStash signing keys not configured" },
            { status: 401 },
        );
    }
    const body = await request.text();
    const signature = request.headers.get("upstash-signature") || "";
    try {
        await verifyQstashCallback({ currentSigningKey, nextSigningKey, signature, body, requestUrl: request.url });
    } catch {
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    try {
        const result = await runSweeps();
        return sweepResponse(result);
    } catch (e) {
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "Sweep failed" },
            { status: 500 },
        );
    }
}

export const GET = withCronMonitor(CRON_MONITORS.abandonedCartRecovery, runScheduled);
export const POST = withFailureReport("abandoned-cart-recovery-qstash", runQueued);
