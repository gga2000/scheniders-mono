import { hashKey } from "@tanstack/react-query";
import { RESEND_WAITS_MS, WAIT_FOR_LINE_MS, isConnectionFailure, resendUntilAnswered, waitForConnection } from "@/lib/connection";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";
import { normalizeOrder } from "@/lib/order-normalize-utils";
import { diag } from "@/lib/diag";
import { LoadFailure, loadFailureKindFromStatus } from "@/lib/load-failure";
import { addDaysToDayKey, baghdadDayStart, type OrderWindow } from "@/lib/order-window";
import {
    PREVIEW_HEAD_ROWS,
    PREVIEW_PINNED_MAX,
    mergePreviewHead,
    windowWantsPreview,
    type OrderListPreview,
} from "@/lib/orders/list-preview";
import { buildStatusUpdate, type StatusUpdateContext } from "@/lib/orders/status-update";
import { FutureOrderDateError, isFutureCreatedAtViolation } from "@/lib/order-date-guard";
import { ExchangedOrderStatusError, isExchangedOriginalStatusViolation } from "@/lib/order-status-guard";
import { EXPORT_COLUMNS, LIST_COLUMNS, ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { OPEN_RETURN_STATUSES } from "@/lib/refunds/refund-reporting";
import { runInSequentialBatches, type BatchOutcome, type BulkProgress } from "@/lib/order-bulk-batches";
import { normalizePhoneForSearch } from "@/lib/order-utils";
import { cleanSerial, serialKey } from "@/lib/serials/serials";
import {
    MAX_SEARCH_RESULTS,
    MIN_PHONE_DIGITS,
    buildDirectSearchFilters,
    parseOrderSearchTerm,
    rankSearchResults,
} from "@/lib/order-server-search";
import type { TrustRow } from "@/lib/customer-trust-risk";
import {
    PAGE,
    TRUST_LOOKUP_MAX_PHONES,
    attachRiskData,
    fetchTrustBook,
    fetchTrustRows,
    listPage,
    listQuery,
    pageRows,
    readLatestUpdatedAt,
    readNarrowWindow,
    readPage,
    traced,
    tracedSync,
    trustPhones,
    withRiskData,
} from "@/lib/orders/window-read";

/** A batch status write gives up after this long; the batch then falls back to per-order writes. */
const STATUS_BATCH_TIMEOUT_MS = 30_000;

/**
 * PostgREST `or` filter that matches each id, pinned to its expected version
 * when one is known — the batched form of the optimistic-concurrency guard.
 */
export function buildVersionedIdFilter(ids: readonly string[], expectedVersions?: Record<string, number>): string {
    return ids
        .map((id) => {
            const version = expectedVersions?.[id];
            return typeof version === "number" ? `and(id.eq.${id},version.eq.${version})` : `id.eq.${id}`;
        })
        .join(",");
}

/**
 * OrderRepository — Centralized data access for orders.
 *
 * All Supabase queries for the `orders` table go through here.
 * This decouples query construction from hooks/components,
 * making it easy to swap backends or add instrumentation.
 *
 * Every read that is not keyed by the globally unique row `id` takes the
 * active `tenantId` (the caller's `user_profiles.current_tenant_id`, from
 * `useAuth`) and filters on it. RLS remains the enforcement — it limits rows to
 * the tenants the user belongs to — but RLS alone returns the UNION of those
 * tenants, so a user in two tenants would see both books mixed into one list
 * and a per-tenant number (sequence_number) could resolve to the wrong
 * tenant's order. The filter also lets the planner use the tenant-leading
 * indexes.
 */

/** Order uuids per `in.(...)` request — 100 uuids is ~3.7 KB of URL. */
const ID_IN_CHUNK = 100;
const SEARCH_COLUMNS = `${LIST_COLUMNS}, deleted_at, delivery_order_id, waseet_qr_id`;
/** Delta rows carry `deleted_at` so a soft delete realtime missed still removes the row. */
const DELTA_COLUMNS = `${LIST_COLUMNS}, deleted_at`;
/** PostgREST: "Could not find the function … in the schema cache". */
const RPC_NOT_FOUND = "PGRST202";
/**
 * Set once `search_orders_v2` is known to be missing, so every later keystroke
 * goes straight to the direct path instead of paying for a 404 first. Per page
 * load: applying the migration takes effect on the next reload.
 */
let searchRpcMissing = false;

/** Options of a list read. */
export interface ListReadOptions {
    /**
     * Called with the window's head (lib/orders/list-preview.ts) — every pinned
     * row and the newest rows — before the rest of a WIDE window has loaded,
     * and once more when the head's `risk_data` is in. Never after the read has
     * settled, and never for a window of a week or less (it loads in full fast).
     */
    onPreview?: (preview: OrderListPreview) => void;
    /**
     * Load-trace name (lib/perf-trace.ts). Only the read that gates a page
     * passes one, so its stages are not confused with the same stages of a
     * concurrent read (the duplicate-alert margin also calls `findWindow`).
     */
    trace?: string;
    /**
     * `false` skips the customer_trust join (`risk_data` stays unset). For
     * readers that never show risk, such as /finances: the join is one more
     * sequential request per read, or the whole trust book on wide windows.
     */
    withRisk?: boolean;
}

/** Every live order in one of `statuses`, whatever day it arrived. Paged so a long tail never truncates at the server's row cap. */
async function readAllInStatus(tenantId: string, statuses: Order["status"][]): Promise<Order[]> {
    const rows: Order[] = [];
    for (let i = 0; ; i++) {
        const page = await readPage(() =>
            listQuery(supabase, tenantId, null, LIST_COLUMNS)
                .in("status", statuses)
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .range(i * PAGE, i * PAGE + PAGE - 1),
        );
        const got = pageRows([page]);
        rows.push(...got);
        if (got.length < PAGE) break;
    }
    return rows;
}

/**
 * Specific live orders of `tenantId` by uuid, in the list columns, whatever
 * their date or archive state, without `risk_data`. Read in ID_IN_CHUNK slices
 * so the URL stays short; trashed orders are left out, as they are from the list.
 */
async function readByIds(tenantId: string, ids: readonly string[]): Promise<Order[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const chunks: string[][] = [];
    for (let i = 0; i < unique.length; i += ID_IN_CHUNK) {
        chunks.push(unique.slice(i, i + ID_IN_CHUNK));
    }
    const results = await Promise.all(
        chunks.map(chunk =>
            supabase
                .from("orders")
                .select(LIST_COLUMNS)
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .in("id", chunk),
        ),
    );
    return pageRows(results);
}

/**
 * The list's head: every pinned row and the newest `limit` rows, with the
 * window's exact row count, in two parallel requests. The preview is null when
 * the window is empty, or when the pinned read hit PREVIEW_PINNED_MAX (it may
 * then be missing pinned rows, and the preview would not be a prefix of the
 * list). `is_pinned` is a separate read, not a sort key: it is nullable, and
 * `order=is_pinned.desc` puts nulls first.
 */
async function readListHead(
    tenantId: string,
    window: OrderWindow,
    limit: number,
): Promise<{ total: number; preview: OrderListPreview | null }> {
    const [top, pinned] = await Promise.all([
        listQuery(supabase, tenantId, window, LIST_COLUMNS, { count: "exact" })
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(limit),
        listQuery(supabase, tenantId, window, LIST_COLUMNS)
            .eq("is_pinned", true)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(PREVIEW_PINNED_MAX),
    ]);
    if (top.error) throw top.error;
    if (pinned.error) throw pinned.error;
    const total = top.count ?? 0;
    const topRows = pageRows([top]);
    const pinnedRows = pageRows([pinned]);
    if (total === 0 || topRows.length === 0 || pinnedRows.length >= PREVIEW_PINNED_MAX) return { total, preview: null };
    return { total, preview: { ...mergePreviewHead(pinnedRows, topRows, total), total, withRisk: false } };
}

/**
 * A wide window (All Orders, or one over a week) in two stages:
 *
 *   1. small requests only: the head with the exact count when a preview is
 *      wanted (`onPreview`), else a count HEAD. Measured: run beside the
 *      pages, the head took 0.5-1.15s instead of 0.36-0.45s.
 *   2. every order page at once, the trust book (count, then its pages)
 *      alongside them rather than after, and the head's own trust rows so the
 *      preview gets its risk badges early.
 *
 * Page 0 re-reads the head: the result never depends on the preview. Returns
 * the same rows and `risk_data` as the old count → pages → trust read.
 */
async function readWideList(tenantId: string, window: OrderWindow, onPreview?: ListReadOptions["onPreview"], trace?: string, withRisk = true): Promise<Order[]> {
    const _t = performance.now();
    let settled = false;
    const publish = (preview: OrderListPreview) => {
        if (!settled && onPreview) onPreview(preview);
    };
    try {
        let total: number;
        let head: OrderListPreview | null = null;
        if (onPreview) {
            ({ total, preview: head } = await traced(trace, "head", () => readListHead(tenantId, window, PREVIEW_HEAD_ROWS), (h) => ({ total: h.total, rows: h.preview?.rows.length ?? 0 })));
        } else {
            const { count, error } = await traced(trace, "count", () => listQuery(supabase, tenantId, window, "id", { count: "exact", head: true }));
            if (error) throw error;
            total = count ?? 0;
        }
        if (total === 0) {
            diag.log(`[Diag:Repo] wide list rows=0 took=${(performance.now() - _t).toFixed(1)}ms`);
            return [];
        }
        if (head) {
            diag.log(`[Diag:Repo] wide list head rows=${head.rows.length} total=${total} took=${(performance.now() - _t).toFixed(1)}ms`);
            publish(head);
        }

        const pageCount = Math.ceil(total / PAGE);
        // Over TRUST_LOOKUP_MAX_PHONES rows there can be that many customers:
        // read the whole trust book now, beside the pages. Below it, the rows'
        // own phones are looked up once they are in (at most two requests).
        const wholeTrustBook = withRisk && total > TRUST_LOOKUP_MAX_PHONES;
        const headPreview = head;
        const [pages, trustBook] = await Promise.all([
            traced(trace, "pages", () => Promise.all(Array.from({ length: pageCount }, (_, i) => readPage(() => listPage(supabase, tenantId, window, i)))), () => ({ pages: pageCount })),
            wholeTrustBook ? traced(trace, "trust-book", () => fetchTrustBook(supabase, tenantId), (r) => ({ rows: r.length })) : Promise.resolve(null),
            headPreview
                ? fetchTrustRows(supabase, tenantId, trustPhones(headPreview.rows)).then((trust) => {
                    publish({ ...headPreview, rows: attachRiskData(headPreview.rows, trust), withRisk: true });
                })
                : Promise.resolve(),
        ]);
        const rows = tracedSync(trace, "normalize", () => pageRows(pages));
        if (!withRisk) {
            diag.log(`[Diag:Repo] wide list OK rows=${rows.length} pages=${pageCount} risk=skipped took=${(performance.now() - _t).toFixed(1)}ms`);
            return rows;
        }
        const trust = trustBook ?? await traced(trace, "trust-rows", () => fetchTrustRows(supabase, tenantId, trustPhones(rows)), (r) => ({ rows: r.length }));
        const result = tracedSync(trace, "trust-join", () => attachRiskData(rows, trust));
        diag.log(`[Diag:Repo] wide list OK rows=${rows.length} pages=${pageCount} took=${(performance.now() - _t).toFixed(1)}ms`);
        return result;
    } catch (err) {
        diag.log(`[Diag:Repo] wide list ERR err=${err instanceof Error ? err.message : JSON.stringify(err)} took=${(performance.now() - _t).toFixed(1)}ms`);
        throw err;
    } finally {
        settled = true;
    }
}

/** Confirmed orders the desk reads at once; far above a day's shipment. */
const DESK_QUEUE_MAX = 1000;

/** What lib/duplicate-window reads to pair a desk order with a shipped twin. */
const DISPATCH_TWIN_COLUMNS =
    "id, order_id, customer_name, phone, secondary_phone, status, created_at, is_return, is_archived, is_verified_customer";
/** One PostgREST page; a store ships ~60 orders a day. */
const DISPATCH_TWIN_MAX = 1000;

/**
 * An export's day range in Baghdad days, as created_at bounds: from the start
 * of the first day up to (not including) the start of the day after the last.
 * UTC midnights used to cut the file 3 hours off, so orders placed between
 * midnight and 3 AM Baghdad landed in the previous day's export.
 */
export function exportBounds(opts: { dateFrom?: string; dateTo?: string }): { fromTs: string | null; untilTs: string | null } {
    const day = (value: string) => value.slice(0, 10);
    return {
        fromTs: opts.dateFrom ? new Date(baghdadDayStart(day(opts.dateFrom))).toISOString() : null,
        untilTs: opts.dateTo ? new Date(baghdadDayStart(addDaysToDayKey(day(opts.dateTo), 1))).toISOString() : null,
    };
}

/**
 * A failed search read, tagged with whether the request reached the server.
 * Supabase reports a fetch that never left the browser as status 0 with the
 * raw "TypeError: Failed to fetch (host)" as its message; the UI must say
 * "check your connection" for that, never print the message.
 */
function searchFailure(error: { message: string }, status: number): LoadFailure {
    return new LoadFailure(`Order search failed: ${error.message}`, loadFailureKindFromStatus(status), { cause: error });
}

/** The largest value the orders.sequence_number column (integer) can hold. */
const MAX_SEQUENCE_NUMBER = 2_147_483_647;

/** The order as it is now, to tell our own landed write from someone else's. Throws when it cannot be read. */
async function readForWrite(id: string): Promise<Order | null> {
    const { data, error } = await supabase.from("orders").select(ORDER_READ_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? normalizeOrder(data) : null;
}

/** Whether `order` already holds every value in `updates` (objects compared by content, whatever their key order). */
function holdsValues(order: Order, updates: Partial<Order>): boolean {
    const held = new Map<string, unknown>(Object.entries(order));
    return Object.entries(updates).every(([key, value]) => hashKey([held.get(key) ?? null]) === hashKey([value ?? null]));
}

export const orderRepository = {
    /**
     * Every active (non-archived, not trashed) order, newest first — the
     * All Orders list. See `readWideList`; `onPreview` gets the head first.
     */
    async findAll(tenantId: string, opts: ListReadOptions = {}): Promise<Order[]> {
        return readWideList(tenantId, null, opts.onPreview, opts.trace, opts.withRisk !== false);
    },

    /**
     * The list's head (lib/orders/list-preview.ts) and the window's exact row
     * count: two small parallel reads.
     */
    /**
     * The dispatch desk's queue: every live confirmed order and refund pickup, oldest first, with
     * no date window (a confirmed order from last week still has to ship).
     */
    async findConfirmed(tenantId: string): Promise<Order[]> {
        // The full read: labels need print_count, which list rows do not carry.
        // Refund pickups wait in return_pending (create_after_sale_order), not confirmed,
        // but go out with the same courier run. Replacements are created confirmed.
        const { data, error } = await listQuery(supabase, tenantId, null, ORDER_READ_COLUMNS)
            .or("status.eq.confirmed,and(status.eq.return_pending,is_return.eq.true)")
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .limit(DESK_QUEUE_MAX);
        return pageRows([{ data, error }]);
    },

    /**
     * Orders already handed to the courier (or delivered) since `sinceIso`, in
     * the few columns the 48h double-dispatch check reads. The desk pairs them
     * with its confirmed queue: a customer whose earlier order is already out
     * must not get a second courier. Not the order book: status-filtered,
     * narrow columns, bounded by the queue's oldest order.
     */
    async findShippedSince(tenantId: string, sinceIso: string): Promise<Order[]> {
        const { data, error } = await listQuery(supabase, tenantId, null, DISPATCH_TWIN_COLUMNS)
            .in("status", ["in_transit", "delivered", "completed"])
            .gte("created_at", sinceIso)
            // Newest first: if the cap ever bites, it drops the oldest, which can
            // only pair with the oldest queued orders.
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(DISPATCH_TWIN_MAX);
        if (error) throw error;
        return (data ?? []).map((row) => normalizeOrder(row as unknown as Order));
    },

    /**
     * The window's row count (a count HEAD over the list's own filter): what a
     * list restored from the device plus its delta must add up to. Re-sent once
     * on a transient failure like every list page: on a slow line the 10s
     * timeout aborted it and the check was reported as an error (SCHENIDERS-17).
     */
    async countWindow(tenantId: string, window: OrderWindow): Promise<number> {
        const { count, error } = await readPage(() => listQuery(supabase, tenantId, window, "id", { count: "exact", head: true }));
        if (error) throw error;
        return count ?? 0;
    },

    /**
     * The current `customer_trust` rows for `rows`' customers, to re-attach
     * with `attachRiskData`. A list restored from the device carries the
     * risk_data it was saved with; order deltas do not move trust, so this
     * refreshes it (the whole trust book when there are many customers).
     */
    async findTrustFor(tenantId: string, rows: readonly Order[]): Promise<TrustRow[]> {
        return fetchTrustRows(supabase, tenantId, trustPhones(rows));
    },

    async findHead(tenantId: string, window: OrderWindow, limit = PREVIEW_HEAD_ROWS): Promise<{ total: number; preview: OrderListPreview | null }> {
        return readListHead(tenantId, window, limit);
    },

    /**
     * Fetch orders for an export file, straight from the server.
     *
     * Exports must never be limited to whatever the page happens to have
     * loaded: "this month" or "all orders" has to mean what it says, even once
     * the list fetch is windowed. Scoped to `tenantId`, like every other list
     * read here. No `risk_data`: exports never read it.
     */
    async findForExport(tenantId: string, opts: { dateFrom?: string; dateTo?: string } = {}): Promise<Order[]> {
        const _t = performance.now();
        const step = 1000;
        const { fromTs, untilTs } = exportBounds(opts);

        let countQuery = supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId)
            .is("deleted_at", null)
            .eq("is_archived", false);
        if (fromTs) countQuery = countQuery.gte("created_at", fromTs);
        if (untilTs) countQuery = countQuery.lt("created_at", untilTs);

        const { count, error: countErr } = await countQuery;
        if (countErr) throw countErr;

        const totalRows = count ?? 0;
        if (totalRows === 0) return [];

        const pageCount = Math.ceil(totalRows / step);
        const pages = await Promise.all(
            Array.from({ length: pageCount }, (_, i) => {
                let q = supabase
                    .from("orders")
                    .select(EXPORT_COLUMNS)
                    .eq("tenant_id", tenantId)
                    .is("deleted_at", null)
                    .eq("is_archived", false);
                if (fromTs) q = q.gte("created_at", fromTs);
                if (untilTs) q = q.lt("created_at", untilTs);
                // id breaks created_at ties, so no row lands on two pages or none.
                return q
                    .order("created_at", { ascending: false })
                    .order("id", { ascending: false })
                    .range(i * step, i * step + step - 1);
            }),
        );

        let rows: unknown[] = [];
        for (const { data, error } of pages) {
            if (error) throw error;
            if (data) rows = rows.concat(data);
        }

        diag.log(`[Diag:Repo] findForExport rows=${rows.length} took=${(performance.now() - _t).toFixed(1)}ms`);
        return rows.map(row => normalizeOrder(row as Order));
    },

    /**
     * Fetch only the orders inside the active window.
     *
     * Takes the same `OrderWindow` the realtime predicate uses
     * (lib/order-window.ts), so the rows fetched and the rows realtime is
     * willing to add can never drift apart. A null window means "no date
     * filter" (findAll). A window over a week is read like All Orders
     * (`readWideList`, with `onPreview`); a narrower one — Today, the default —
     * is a count and its pages, whose trust rows follow.
     *
     * Rides idx_orders_tenant_active_created — measured 0.388 ms / 47 buffers for
     * 50 rows, against 4,019 kB for the full book.
     */
    async findWindow(tenantId: string, window: OrderWindow, opts: ListReadOptions = {}): Promise<Order[]> {
        if (!window) return this.findAll(tenantId, opts);
        if (windowWantsPreview(window)) return readWideList(tenantId, window, opts.onPreview, opts.trace, opts.withRisk !== false);
        return readNarrowWindow(supabase, tenantId, window, opts);
    },

    /**
     * Refund rows paid back inside a range of Baghdad days, whatever day they
     * were created. Finances files a refund on the day the money went back, so
     * a refund created in September and paid in October must be read for
     * October even though the October window (by created_at) never loads it.
     */
    async findRefundsPaidBetween(tenantId: string, fromDay: string, toDay: string): Promise<Order[]> {
        const fromTs = new Date(baghdadDayStart(fromDay)).toISOString();
        const untilTs = new Date(baghdadDayStart(addDaysToDayKey(toDay, 1))).toISOString();
        const rows = await fetchAllPages<unknown>((from, to) =>
            supabase
                .from("orders")
                .select(LIST_COLUMNS)
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .eq("is_archived", false)
                .gte("refund_paid_at", fromTs)
                .lt("refund_paid_at", untilTs)
                .order("refund_paid_at", { ascending: false })
                .order("id", { ascending: false })
                .range(from, to),
        );
        return rows.map((row) => normalizeOrder(row as Order));
    },

    /** Every return of the shop that has not paid the customer yet, whatever day it was made. */
    async findOpenReturns(tenantId: string): Promise<Order[]> {
        const rows = await fetchAllPages<unknown>((from, to) =>
            supabase
                .from("orders")
                .select(LIST_COLUMNS)
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .eq("is_archived", false)
                .eq("is_return", true)
                .in("status", OPEN_RETURN_STATUSES)
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .range(from, to),
        );
        return rows.map((row) => normalizeOrder(row as Order));
    },

    /**
     * Row count for an export scope, without transferring any rows.
     *
     * The export scope picker advertises "this month — N orders" before the
     * merchant commits. Those numbers have to describe the server's data, not
     * the window the page happens to hold, or the picker promises one thing and
     * the file delivers another.
     */
    async countForExport(tenantId: string, opts: { dateFrom?: string; dateTo?: string } = {}): Promise<number> {
        let q = supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId)
            .is("deleted_at", null)
            .eq("is_archived", false);
        const { fromTs, untilTs } = exportBounds(opts);
        if (fromTs) q = q.gte("created_at", fromTs);
        if (untilTs) q = q.lt("created_at", untilTs);
        const { count, error } = await q;
        if (error) throw error;
        return count ?? 0;
    },

    /**
     * Incremental sync: every order modified at or after a given timestamp —
     * live, archived and trashed — so the client can apply each kind of change.
     * Rows carry `deleted_at` on top of LIST_COLUMNS: a soft delete is an
     * UPDATE (trg_orders_updated_at moves `updated_at`), and a delta that
     * filtered trashed rows out could never remove a trashed order realtime
     * missed. Callers drop the column before a row enters a list cache.
     */
    async findChangedSince(tenantId: string, sinceTimestamp: string): Promise<Order[]> {
        const { data, error } = await supabase
            .from("orders")
            .select(DELTA_COLUMNS)
            .eq("tenant_id", tenantId)
            .gte("updated_at", sinceTimestamp)
            .order("updated_at", { ascending: false });

        if (error) throw error;
        return withRiskData(supabase, tenantId, (data || []).map(row => normalizeOrder(row as unknown as Order)));
    },

    /**
     * The newest `updated_at` among the tenant's orders (archived and trashed
     * included — the same rows `findChangedSince` reads), or null when
     * there are none. Read BEFORE a list fetch, it is the point the fetched
     * cache is known complete up to: every later change has a later stamp and
     * a delta from here (minus an overlap) returns it. One row, the same shape
     * as the realtime heartbeat's check.
     */
    async findLatestUpdatedAt(tenantId: string): Promise<string | null> {
        return readLatestUpdatedAt(supabase, tenantId);
    },

    /** Fetch all archived orders, newest first. */
    async findArchived(tenantId: string): Promise<Order[]> {
        const rows: Order[] = [];
        let from = 0;
        const step = 1000;

        while (true) {
            const page = await supabase
                .from("orders")
                .select(LIST_COLUMNS)
                .eq("tenant_id", tenantId)
                .is("deleted_at", null)
                .eq("is_archived", true)
                .order("created_at", { ascending: false })
                .range(from, from + step - 1);

            const pageOrders = pageRows([page]);
            rows.push(...pageOrders);
            from += step;
            if (pageOrders.length < step) break;
        }

        return withRiskData(supabase, tenantId, rows);
    },

    /**
     * Search the caller's whole order book — every date, every status, archived
     * included, trashed excluded (the trash screen is where deleted orders
     * live) — for a typed term. See lib/order-server-search.ts
     * for what a term matches and how results are ranked.
     *
     * Prefers `search_orders_v2` (migration 20261012120000: indexed, and folds
     * Arabic name variants). Until that migration is applied the RPC does not
     * exist (PostgREST PGRST202); the same search then runs as two selects on
     * `orders`. Both paths are limited to `tenantId`. Any OTHER error is
     * thrown — a failing search must not read as "no orders match".
     */
    async search(tenantId: string, term: string, limit = MAX_SEARCH_RESULTS): Promise<Order[]> {
        const parsed = parseOrderSearchTerm(term);
        if (!parsed) return [];
        const cappedLimit = Math.min(Math.max(1, limit), MAX_SEARCH_RESULTS);

        let rows: Order[] | null = null;
        if (!searchRpcMissing) {
            const { data, error, status } = await supabase
                .rpc("search_orders_v2", { p_tenant_id: tenantId, p_term: parsed.text, p_limit: cappedLimit })
                .select(SEARCH_COLUMNS)
                .is("deleted_at", null);
            if (error) {
                if (error.code !== RPC_NOT_FOUND) throw searchFailure(error, status);
                searchRpcMissing = true;
                diag.log(`[Diag:Repo] search_orders_v2 not deployed; using direct selects`);
            } else {
                rows = (data ?? []) as unknown as Order[];
            }
        }

        if (rows === null) {
            const filters = buildDirectSearchFilters(parsed);
            const [exact, partial] = await Promise.all(
                [filters.exact, filters.partial].map(or =>
                    supabase
                        .from("orders")
                        .select(SEARCH_COLUMNS)
                        .eq("tenant_id", tenantId)
                        .is("deleted_at", null)
                        .or(or)
                        .order("created_at", { ascending: false })
                        .order("id", { ascending: false })
                        .limit(cappedLimit),
                ),
            );
            if (exact.error) throw searchFailure(exact.error, exact.status);
            if (partial.error) throw searchFailure(partial.error, partial.status);
            rows = [
                ...((exact.data ?? []) as unknown as Order[]),
                ...((partial.data ?? []) as unknown as Order[]),
            ];
        }

        const ranked = rankSearchResults(parsed, [rows], cappedLimit);
        return withRiskData(supabase, tenantId, ranked.map(row => normalizeOrder(row)));
    },

    /**
     * Every live order of one customer, whatever its date: same normalized
     * phone, not trashed, not archived. The compare modal needs these because
     * the loaded list is a date window — a customer's order from last month is
     * never in it. Runs as a phone search (indexed), then keeps exact matches
     * only, so a partial-digit match on another customer cannot slip in.
     */
    async findCustomerOrders(tenantId: string, phone: string): Promise<Order[]> {
        const normalized = normalizePhoneForSearch(phone);
        if (normalized.length < MIN_PHONE_DIGITS) return [];
        const matches = await this.search(tenantId, normalized);
        return matches.filter(o =>
            !o.deleted_at && !o.is_archived && normalizePhoneForSearch(o.phone) === normalized,
        );
    },

    /**
     * Specific orders of `tenantId` by uuid, in the list columns, whatever their
     * date or archive state. For readers that link to orders (chat threads) —
     * the loaded list is a date window, so a linked order is usually not in it.
     * Trashed orders are left out, as they are from the list.
     */
    async findByIds(tenantId: string, ids: readonly string[]): Promise<Order[]> {
        return withRiskData(supabase, tenantId, await readByIds(tenantId, ids));
    },

    /**
     * Every live order in transit, whatever day it arrived: the «قيد التوصيل»
     * tab shows them all regardless of the date filter. Paged so a long tail of
     * parcels never truncates at the server's row cap.
     */
    async findInTransit(tenantId: string): Promise<Order[]> {
        return withRiskData(supabase, tenantId, await readAllInStatus(tenantId, ["in_transit"]));
    },

    /**
     * Every live order in one status, whatever day it arrived: the orders a
     * phone opens one after another (hooks/use-order-run.ts). Paged like
     * findInTransit.
     */
    async findWaiting(tenantId: string, status: Order["status"]): Promise<Order[]> {
        return withRiskData(supabase, tenantId, await readAllInStatus(tenantId, [status]));
    },

    /**
     * The orders behind the parcels get_cash_on_the_road names (lib/finance/
     * cash-on-the-road.ts), in the list columns and without the trust join,
     * whatever day they arrived. The database decides which parcels are on the
     * road; Advanced Finances reads these rows for what it lists about each one
     * (customer, city, courier).
     */
    async findOnTheRoad(tenantId: string, ids: readonly string[]): Promise<Order[]> {
        return readByIds(tenantId, ids);
    },

    /**
     * Every live confirmed order of the shop, whatever day it arrived, without
     * the trust join: Advanced Finances' «مؤكد · بعده ما انشحن» is the shop's
     * whole wait to ship, not the picked period's (#1653). Paged like
     * findInTransit. Unlike findConfirmed (the dispatch desk), no refund
     * pickups and no label columns.
     */
    async findConfirmedForFinances(tenantId: string): Promise<Order[]> {
        return readAllInStatus(tenantId, ["confirmed"]);
    },

    /** Fetch a single order by ID (all columns for detail view). */
    async findById(id: string): Promise<Order | null> {
        const { data, error } = await supabase
            .from("v_orders_with_risk")
            .select("*")
            .eq("id", id)
            .single();

        if (error) {
            if (error.code === "PGRST116") return null; // Not found
            throw error;
        }
        return data ? normalizeOrder(data) : null;
    },

    /** Fetch a single order of `tenantId` by its display order_id (not the uuid). Returns null if none. */
    async findByOrderId(tenantId: string, orderId: string): Promise<Order | null> {
        const { data, error } = await supabase
            .from("v_orders_with_risk")
            .select("*")
            .eq("tenant_id", tenantId)
            .eq("order_id", orderId)
            .limit(1)
            .maybeSingle();
        if (error) throw error;
        return data ? normalizeOrder(data as unknown as Order) : null;
    },

    /**
     * Resolve an order from a scanned or typed reference, for the returns flow.
     *
     * Printed labels and staff use several identifiers interchangeably, so a
     * single `order_id` lookup misses common cases (notably refund/returned
     * orders, which staff type by their short UI number). Tries, in priority:
     *   1. the canonical `order_id` (shipping-label barcode / QR),
     *   2. the short per-tenant `sequence_number` — the number shown in the UI
     *      and on invoices, so the one people type when a label won't scan,
     *   3. the delivery company's `waseet_qr_id` printed on its own label.
     * First exact match wins (deterministic; order_id takes precedence over a
     * colliding sequence_number). Every lookup is limited to `tenantId`:
     * sequence_number is only unique per tenant, so without it a user in two
     * tenants could get the other tenant's order. Returns null only when
     * nothing matches.
     */
    async findByScanRef(tenantId: string, ref: string): Promise<Order | null> {
        const value = (ref ?? "").trim();
        if (!value) return null;

        // 1. Canonical order_id (exact). Most labels carry this.
        const byOrderId = await this.findByOrderId(tenantId, value);
        if (byOrderId) return byOrderId;

        // 2. Short per-tenant sequence_number — only attempt for a pure integer.
        if (/^\d+$/.test(value)) {
            const seq = Number(value);
            // sequence_number is a 4-byte integer: a longer number (a product barcode
            // scanned at the packing station, a full order number) can never be one,
            // and asking for it makes the database refuse the whole request.
            if (seq <= MAX_SEQUENCE_NUMBER) {
                const { data, error } = await supabase
                    .from("v_orders_with_risk")
                    .select("*")
                    .eq("tenant_id", tenantId)
                    .eq("sequence_number", seq)
                    .limit(1)
                    .maybeSingle();
                if (error) throw error;
                if (data) return normalizeOrder(data as unknown as Order);
            }
        }

        // 3. Delivery-company QR id printed on the carrier's own label.
        const { data, error } = await supabase
            .from("v_orders_with_risk")
            .select("*")
            .eq("tenant_id", tenantId)
            .eq("waseet_qr_id", value)
            .limit(1)
            .maybeSingle();
        if (error) throw error;
        return data ? normalizeOrder(data as unknown as Order) : null;
    },

    /**
     * The order a piece's serial number went out on (table order_serials); the
     * newest one, for a piece that came back and was sold again.
     */
    async findBySerial(tenantId: string, ref: string): Promise<Order | null> {
        const serial = cleanSerial(ref ?? "");
        if (!serial) return null;
        const { data, error } = await supabase
            .from("order_serials")
            .select("order_id")
            .eq("tenant_id", tenantId)
            .eq("serial_key", serialKey(serial))
            .order("added_at", { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) throw error;
        if (!data) return null;
        const { data: order, error: orderError } = await supabase
            .from("v_orders_with_risk")
            .select("*")
            .eq("tenant_id", tenantId)
            .eq("id", data.order_id)
            .maybeSingle();
        if (orderError) throw orderError;
        return order ? normalizeOrder(order as unknown as Order) : null;
    },

    /**
     * Update an order by ID. Verifies the write actually affected a row.
     *
     * Conflict detection uses `version`, not `updated_at`: `version` is
     * incremented server-side by the `increment_orders_version` trigger on every
     * UPDATE, so it always moves. `updated_at` was not maintained on platform
     * writes, which silently disabled this guard entirely (CON-1).
     *
     * A write that got no answer is sent again, by us or by the browser itself
     * when a kept-open connection was cut. It may have landed all the same; the
     * resend then conflicts with it, so on a conflict the row is read
     * back, and one that already holds every value we sent is our own write.
     */
    async update(id: string, updates: Partial<Order>, expectedVersion?: number): Promise<Order> {
        return resendUntilAnswered(async () => {
            try {
                return await this.updateOnce(id, updates, expectedVersion);
            } catch (error) {
                if (!(error instanceof Error) || error.message !== "CONFLICT_DETECTED") throw error;
                const current = await readForWrite(id);
                if (!current || !holdsValues(current, updates)) throw error;
                diag.log(`[Diag:Repo] update CONFLICT resolved: our own write had already landed for ${id}`);
                return current;
            }
        });
    },

    /** One try of `update`. */
    async updateOnce(id: string, updates: Partial<Order>, expectedVersion?: number): Promise<Order> {
        const _t = performance.now();
        diag.log(`[Diag:Repo] update START orderId=${id} fields=${Object.keys(updates).join(',')} expectedVersion=${expectedVersion}`);

        let query = supabase
            .from("orders")
            .update(updates)
            .eq("id", id);

        if (typeof expectedVersion === "number") {
            query = query.eq("version", expectedVersion);
        }

        const { data, error } = await query
            .select(ORDER_READ_COLUMNS)
            .maybeSingle();

        if (error) {
            if (typeof expectedVersion === "number" && error.code === 'PGRST116') {
                diag.log(`[Diag:Repo] update CONFLICT orderId=${id} (PGRST116) took=${(performance.now() - _t).toFixed(1)}ms`);
                throw new Error("CONFLICT_DETECTED");
            }
            diag.log(`[Diag:Repo] update ERR orderId=${id} err=${error.message} took=${(performance.now() - _t).toFixed(1)}ms`);
            // The future-created_at trigger refusing a write is a field error
            // the form can point at, not a generic failure.
            if (isFutureCreatedAtViolation(error)) throw new FutureOrderDateError();
            throw error;
        }
        
        if (!data) {
            if (typeof expectedVersion === "number") {
                diag.log(`[Diag:Repo] update CONFLICT orderId=${id} took=${(performance.now() - _t).toFixed(1)}ms`);
                throw new Error("CONFLICT_DETECTED");
            }
            diag.log(`[Diag:Repo] update NULL orderId=${id} (RLS reject?) took=${(performance.now() - _t).toFixed(1)}ms`);
            throw new Error("Update failed: row not found or write was rejected. Try refreshing.");
        }
        
        diag.log(`[Diag:Repo] update OK orderId=${id} took=${(performance.now() - _t).toFixed(1)}ms`);
        return normalizeOrder(data);
    },

    /**
     * Update order status with automatic timestamp fields. Verifies write.
     * A failed write is tried once more; one that got no answer is sent again
     * for about 20 s, and waits for the line while it is down. The version
     * guard makes every resend safe.
     */
    async updateStatus(
        id: string,
        status: Order["status"],
        rejectionReason?: string,
        last_status_changed_by_name?: string,
        last_status_changed_by_avatar?: string,
        expectedVersion?: number,
        rejectionReasonId?: string,
        keepReason?: boolean
    ): Promise<Order> {
        const updateData = buildStatusUpdate(status, {
            rejectionReason,
            rejectionReasonId,
            changedByName: last_status_changed_by_name,
            changedByAvatar: last_status_changed_by_avatar,
            keepReason,
        });

        diag.log(`[Diag:Repo] updateStatus START orderId=${id} status=${status} expectedVersion=${expectedVersion}`);
        for (let attempt = 0; ; attempt++) {
            try {
                const t0 = performance.now();
                // Wrap the Supabase call with a timeout to prevent infinite hangs
                const timeoutMs = 30_000;
                let query = supabase
                    .from("orders")
                    .update(updateData)
                    .eq("id", id);
                    
                if (typeof expectedVersion === "number") {
                    query = query.eq("version", expectedVersion);
                }
                
                const supabasePromise = query
                    .select(ORDER_READ_COLUMNS)
                    .maybeSingle();

                const timeoutPromise = new Promise<never>((_, reject) =>
                    setTimeout(() => reject(new Error(`updateStatus timed out after ${timeoutMs}ms for order ${id}`)), timeoutMs)
                );

                const { data, error } = await Promise.race([supabasePromise, timeoutPromise]);
                const elapsed = Math.round(performance.now() - t0);

                if (error) {
                    if (typeof expectedVersion === "number" && error.code === 'PGRST116') {
                        diag.error(`[updateStatus] attempt ${attempt + 1} CONFLICT for ${id} in ${elapsed}ms (PGRST116)`);
                        throw new Error("CONFLICT_DETECTED");
                    }
                    if (isExchangedOriginalStatusViolation(error)) throw new ExchangedOrderStatusError();
                    diag.error(`[updateStatus] attempt ${attempt + 1} FAILED for ${id} in ${elapsed}ms:`, error.message);
                    throw error;
                }
                if (!data) {
                    if (typeof expectedVersion === "number") {
                        diag.error(`[updateStatus] attempt ${attempt + 1} CONFLICT for ${id} in ${elapsed}ms`);
                        throw new Error("CONFLICT_DETECTED");
                    }
                    diag.error(`[updateStatus] attempt ${attempt + 1} returned NULL for ${id} in ${elapsed}ms (RLS reject?)`);
                    throw new Error("Status update failed: row not found or write was rejected. Try refreshing.");
                }
                diag.log(`[updateStatus] attempt ${attempt + 1} SUCCESS for ${id} in ${elapsed}ms, status=${data.status}`);
                return normalizeOrder(data);
            } catch (caught) {
                let err: unknown = caught;
                diag.warn(`[updateStatus] attempt ${attempt + 1} error for ${id}:`, err instanceof Error ? err.message : err);

                // A CONFLICT after a retry is usually OUR OWN earlier attempt that
                // committed before its response arrived (network timeout). Re-read
                // the row: if it already carries the status we were setting, the
                // write landed and this is a false conflict. Anything else is a
                // genuine concurrent edit and must still surface. On our first
                // try the earlier one was sent by the browser itself or by a page
                // since closed (lib/outbox), so the row must name us as well.
                if (err instanceof Error && err.message === "CONFLICT_DETECTED") {
                    try {
                        const current = await readForWrite(id);
                        const ours = attempt > 0 || (!!last_status_changed_by_name && current?.last_status_changed_by_name === last_status_changed_by_name);
                        if (current?.status === status && ours) {
                            diag.log(`[updateStatus] CONFLICT resolved: our own write had already landed for ${id}`);
                            return current;
                        }
                    } catch (readError) {
                        // No answer to the check either: still unknown, so try again below.
                        err = readError;
                    }
                }

                // Do not retry on intentional application errors or data conflicts
                if (err instanceof ExchangedOrderStatusError) throw err;
                if (err instanceof Error && (err.message === "CONFLICT_DETECTED" || err.message.includes("row not found"))) {
                    throw err;
                }

                const noAnswer = isConnectionFailure(err);
                const wait = noAnswer ? RESEND_WAITS_MS[attempt] : attempt === 0 ? 1_000 : undefined;
                if (wait === undefined) throw err;
                await new Promise(r => setTimeout(r, wait));
                if (noAnswer) await waitForConnection(WAIT_FOR_LINE_MS);
            }
        }
    },

    /**
     * Change the status of up to one batch of orders in a single statement.
     *
     * One UPDATE for the whole batch, so its row triggers run inside one
     * transaction instead of N transactions queueing for the same products lock.
     * Rows that come back were written; rows that do not were filtered out by
     * the version guard (a concurrent edit) or by RLS, and are reported failed.
     *
     * If the statement itself errors — one row refused by a trigger, a timeout,
     * a deadlock — nothing in it committed, so the batch is retried one order at
     * a time to isolate the bad row and land the rest.
     */
    async updateStatusBatch(
        orderIds: string[],
        status: Order["status"],
        ctx: StatusUpdateContext,
        expectedVersions?: Record<string, number>
    ): Promise<{
        successfulOperations: { id: string, order: Order }[],
        failedOperations: { id: string, error: unknown }[]
    }> {
        const t0 = performance.now();
        const { data, error } = await supabase
            .from("orders")
            .update(buildStatusUpdate(status, ctx))
            .in("id", orderIds)
            .or(buildVersionedIdFilter(orderIds, expectedVersions))
            .select(ORDER_READ_COLUMNS)
            .abortSignal(AbortSignal.timeout(STATUS_BATCH_TIMEOUT_MS));
        const elapsed = Math.round(performance.now() - t0);

        if (error) {
            diag.warn(`[updateStatusBatch] batch of ${orderIds.length} failed in ${elapsed}ms (${error.code ?? "?"}: ${error.message}); retrying per order`);
            return this.updateStatusOneByOne(orderIds, status, ctx, expectedVersions);
        }

        const written = new Map((data ?? []).map((row) => [row.id as string, normalizeOrder(row)]));
        const successfulOperations: { id: string, order: Order }[] = [];
        const failedOperations: { id: string, error: unknown }[] = [];
        for (const id of orderIds) {
            const order = written.get(id);
            if (order) {
                successfulOperations.push({ id, order });
            } else if (typeof expectedVersions?.[id] === "number") {
                failedOperations.push({ id, error: new Error("CONFLICT_DETECTED") });
            } else {
                failedOperations.push({ id, error: new Error("Status update failed: row not found or write was rejected. Try refreshing.") });
            }
        }
        diag.log(`[updateStatusBatch] batch of ${orderIds.length} in ${elapsed}ms ok=${successfulOperations.length} failed=${failedOperations.length}`);
        return { successfulOperations, failedOperations };
    },

    /**
     * Per-order fallback for a batch whose statement errored. Sequential, so it
     * cannot contend with itself. A transport error on the batch may still have
     * committed it, so a version conflict here is re-read: if the row already
     * carries the target status, that is our own write, not someone else's.
     */
    async updateStatusOneByOne(
        orderIds: string[],
        status: Order["status"],
        ctx: StatusUpdateContext,
        expectedVersions?: Record<string, number>
    ): Promise<{
        successfulOperations: { id: string, order: Order }[],
        failedOperations: { id: string, error: unknown }[]
    }> {
        const successfulOperations: { id: string, order: Order }[] = [];
        const failedOperations: { id: string, error: unknown }[] = [];
        for (const id of orderIds) {
            try {
                const order = await this.updateStatus(
                    id,
                    status,
                    ctx.rejectionReason,
                    ctx.changedByName,
                    ctx.changedByAvatar,
                    expectedVersions?.[id],
                    ctx.rejectionReasonId,
                    ctx.keepReason
                );
                successfulOperations.push({ id, order });
            } catch (error) {
                if (error instanceof Error && error.message === "CONFLICT_DETECTED") {
                    const { data: current, error: readError } = await supabase
                        .from("orders")
                        .select(ORDER_READ_COLUMNS)
                        .eq("id", id)
                        .maybeSingle();
                    if (!readError && current && current.status === status) {
                        successfulOperations.push({ id, order: normalizeOrder(current) });
                        continue;
                    }
                }
                failedOperations.push({ id, error });
            }
        }
        return { successfulOperations, failedOperations };
    },

    /**
     * Update order status in bulk: small batches, one at a time, ids ascending
     * (see lib/order-bulk-batches for why). `onBatchSettled` runs after each
     * batch — the caller writes that batch's status history there — and
     * `onProgress` reports orders settled so far.
     */
    async bulkUpdateStatus(
        orderIds: string[],
        status: Order["status"],
        rejectionReason?: string,
        last_status_changed_by_name?: string,
        last_status_changed_by_avatar?: string,
        expectedVersions?: Record<string, number>,
        hooks?: {
            onBatchSettled?: (outcome: BatchOutcome<{ id: string, order: Order }>) => Promise<void> | void;
            onProgress?: (progress: BulkProgress) => void;
            /** These are refund or replacement orders: their reason stays (StatusUpdateContext). */
            keepReason?: boolean;
        }
    ): Promise<{
        successfulOperations: { id: string, order: Order }[],
        failedOperations: { id: string, error: unknown }[]
    }> {
        diag.log(`[Diag:Repo] bulkUpdateStatus START count=${orderIds.length} status=${status}`);
        const ctx: StatusUpdateContext = {
            rejectionReason,
            changedByName: last_status_changed_by_name,
            changedByAvatar: last_status_changed_by_avatar,
            keepReason: hooks?.keepReason,
        };

        const { succeeded, failed } = await runInSequentialBatches<{ id: string, order: Order }>({
            ids: orderIds,
            runBatch: async (batch) => {
                const { successfulOperations, failedOperations } =
                    await this.updateStatusBatch(batch, status, ctx, expectedVersions);
                return { succeeded: successfulOperations, failed: failedOperations };
            },
            onBatchSettled: hooks?.onBatchSettled,
            onProgress: hooks?.onProgress,
        });

        diag.log(`[Diag:Repo] bulkUpdateStatus DONE success=${succeeded.length} failed=${failed.length}`);
        return { successfulOperations: succeeded, failedOperations: failed };
    },

    /**
     * Move many orders to another day (or clear the postponement with `null`):
     * small sequential batches like the status bulk, one UPDATE per batch with
     * the version guard. Rows that do not come back were changed by someone
     * else meanwhile (or filtered by RLS) and are reported failed. A statement
     * error fails the whole batch; later batches still run.
     */
    async bulkUpdateScheduledDate(
        orderIds: string[],
        scheduledDate: string | null,
        expectedVersions?: Record<string, number>,
        hooks?: {
            onBatchSettled?: (outcome: BatchOutcome<{ id: string, order: Order }>) => Promise<void> | void;
            onProgress?: (progress: BulkProgress) => void;
        }
    ): Promise<{
        successfulOperations: { id: string, order: Order }[],
        failedOperations: { id: string, error: unknown }[]
    }> {
        const { succeeded, failed } = await runInSequentialBatches<{ id: string, order: Order }>({
            ids: orderIds,
            runBatch: async (batch) => {
                const { data, error } = await supabase
                    .from("orders")
                    .update({ scheduled_date: scheduledDate })
                    .in("id", batch)
                    .or(buildVersionedIdFilter(batch, expectedVersions))
                    .select(ORDER_READ_COLUMNS)
                    .abortSignal(AbortSignal.timeout(STATUS_BATCH_TIMEOUT_MS));
                if (error) throw error;

                const written = new Map((data ?? []).map((row) => [row.id as string, normalizeOrder(row)]));
                const okRows: { id: string, order: Order }[] = [];
                const badRows: { id: string, error: unknown }[] = [];
                for (const id of batch) {
                    const order = written.get(id);
                    if (order) okRows.push({ id, order });
                    else if (typeof expectedVersions?.[id] === "number") badRows.push({ id, error: new Error("CONFLICT_DETECTED") });
                    else badRows.push({ id, error: new Error("Reschedule failed: row not found or write was rejected. Try refreshing.") });
                }
                return { succeeded: okRows, failed: badRows };
            },
            onBatchSettled: hooks?.onBatchSettled,
            onProgress: hooks?.onProgress,
        });
        return { successfulOperations: succeeded, failedOperations: failed };
    },

    /** Hard-delete an order by ID. */
    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from("orders")
            .delete()
            .eq("id", id);

        if (error) throw error;
    },
};
