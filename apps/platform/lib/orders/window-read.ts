import type { SupabaseClient } from "@supabase/supabase-js";
import type { Order } from "@/types/order";
import { normalizeOrder } from "@/lib/order-normalize-utils";
import { diag } from "@/lib/diag";
import { perfTrace } from "@/lib/perf-trace";
import type { OrderWindow } from "@/lib/order-window";
import { LIST_COLUMNS } from "@/lib/repositories/order-columns";
import { TRUST_RISK_COLUMNS, buildRiskData, normalizePhoneLikeDb, trustKey, type TrustRow } from "@/lib/customer-trust-risk";

/**
 * The orders list's reads, with the client passed in: the browser's for
 * OrderRepository, the signed-in user's server client for the first-load list
 * (lib/boot/orders-read.ts), so both read the same rows the same way.
 */

/**
 * Unique phones above which `withRiskData` reads the caller's whole
 * `customer_trust` book (paged, PK order) instead of `phone=in.(...)` chunks:
 * a full-book list touches most customers anyway, and a few 1,000-row pages
 * beat dozens of chunked requests. Measured: 4.6 ms per 1,000-row trust page.
 */
export const TRUST_LOOKUP_MAX_PHONES = 200;
/** Phones per `in.(...)` request — keeps the URL well under proxy limits. */
const TRUST_IN_CHUNK = 100;
export const PAGE = 1000;

/**
 * Times a list page whose request failed in transit is re-read before the
 * whole read fails. A list read is several parallel pages; without this one
 * page passing the client's 10s fetch timeout (lib/supabase.ts) failed the
 * read, and React Query's retry re-read every page, the count and the trust
 * book from scratch: measured +12s on a sidebar click to /orders.
 */
export const PAGE_RETRIES = 1;

/**
 * A failed page read that is worth sending again unchanged: the request got
 * no response (an abort, the timeout, a network error — PostgREST-js reports
 * those as status 0) or the gateway failed (5xx). A 4xx is the request's own
 * fault and fails at once.
 */
export function isTransientReadFailure(result: { error: unknown; status?: number }): boolean {
    if (!result.error || typeof result.status !== "number") return false;
    return result.status === 0 || result.status >= 500;
}

/** One page GET, re-sent up to PAGE_RETRIES times on a transient failure. Pages are idempotent reads. */
export async function readPage<T extends { error: unknown; status?: number }>(read: () => PromiseLike<T>): Promise<T> {
    let result = await read();
    for (let attempt = 1; attempt <= PAGE_RETRIES && isTransientReadFailure(result); attempt++) {
        diag.warn(`[Diag:Repo] list page failed in transit (status ${result.status}) — re-reading that page, attempt ${attempt}`);
        perfTrace.markRepeat("list:page-retry", { status: result.status ?? -1, attempt });
        result = await read();
    }
    return result;
}

export async function fetchTrustRows(client: SupabaseClient, tenantId: string, phones: string[]): Promise<TrustRow[]> {
    if (phones.length === 0) return [];

    if (phones.length <= TRUST_LOOKUP_MAX_PHONES) {
        const chunks: string[][] = [];
        for (let i = 0; i < phones.length; i += TRUST_IN_CHUNK) {
            chunks.push(phones.slice(i, i + TRUST_IN_CHUNK));
        }
        const results = await Promise.all(
            chunks.map(chunk =>
                client.from("customer_trust").select(TRUST_RISK_COLUMNS).eq("tenant_id", tenantId).in("phone", chunk),
            ),
        );
        const rows: TrustRow[] = [];
        for (const { data, error } of results) {
            if (error) throw error;
            if (data) rows.push(...(data as unknown as TrustRow[]));
        }
        return rows;
    }

    return fetchTrustBook(client, tenantId);
}

/**
 * The caller's whole `customer_trust` book for `tenantId`: a count, then every
 * 1,000-row page at once (PK order). RLS (tenant_isolation_all) limits it to
 * the caller's tenants; the tenant filter keeps it to the one the list
 * belongs to.
 */
export async function fetchTrustBook(client: SupabaseClient, tenantId: string): Promise<TrustRow[]> {
    const { count, error: countErr } = await client
        .from("customer_trust")
        .select("phone", { count: "exact", head: true })
        .eq("tenant_id", tenantId);
    if (countErr) throw countErr;
    const total = count ?? 0;
    const results = await Promise.all(
        Array.from({ length: Math.ceil(total / PAGE) }, (_, i) =>
            readPage(() =>
                client
                    .from("customer_trust")
                    .select(TRUST_RISK_COLUMNS)
                    .eq("tenant_id", tenantId)
                    .order("tenant_id", { ascending: true })
                    .order("phone", { ascending: true })
                    .range(i * PAGE, i * PAGE + PAGE - 1),
            ),
        ),
    );
    const rows: TrustRow[] = [];
    for (const { data, error } of results) {
        if (error) throw error;
        if (data) rows.push(...(data as unknown as TrustRow[]));
    }
    return rows;
}

/** The distinct normalized phones of `rows` — the keys of their trust rows. */
export function trustPhones(rows: readonly Order[]): string[] {
    const phones = new Set<string>();
    for (const row of rows) {
        const p = normalizePhoneLikeDb(row.phone);
        if (p) phones.add(p);
    }
    return [...phones];
}

/**
 * Attach `risk_data` to list rows from their tenant's trust rows, reproducing
 * `v_orders_with_risk`'s LEFT JOIN on (tenant_id, normalize_phone(phone)). A
 * row without a trust row gets `buildRiskData(undefined)`, as the view does.
 */
export function attachRiskData(rows: readonly Order[], trustRows: readonly TrustRow[]): Order[] {
    const trust = new Map<string, TrustRow>();
    for (const ct of trustRows) {
        trust.set(trustKey(ct.tenant_id, normalizePhoneLikeDb(ct.phone)), ct);
    }
    return rows.map(row => {
        const p = normalizePhoneLikeDb(row.phone);
        const ct = row.tenant_id && p ? trust.get(trustKey(row.tenant_id, p)) : undefined;
        return { ...row, risk_data: buildRiskData(ct) };
    });
}

/**
 * Attach `risk_data` to list rows read from `orders`. `rows` all belong to
 * `tenantId` (every list read below filters on it), so only that tenant's
 * `customer_trust` rows are fetched.
 */
export async function withRiskData(client: SupabaseClient, tenantId: string, rows: Order[], trace?: string): Promise<Order[]> {
    if (rows.length === 0) return rows;
    const trust = await traced(trace, "trust-rows", () => fetchTrustRows(client, tenantId, trustPhones(rows)), (r) => ({ rows: r.length }));
    return tracedSync(trace, "trust-join", () => attachRiskData(rows, trust));
}

/** `fn`, timed as `<trace>:<step>` when the read is traced. */
export function traced<T>(trace: string | undefined, step: string, fn: () => PromiseLike<T>, metaOf?: (r: T) => Record<string, number | string | boolean>): Promise<T> {
    return trace ? perfTrace.span(`${trace}:${step}`, async () => fn(), metaOf) : Promise.resolve(fn());
}

/** `fn`, timed as the synchronous block `<trace>-<step>` when the read is traced. */
export function tracedSync<T>(trace: string | undefined, step: string, fn: () => T): T {
    return trace ? perfTrace.time(`${trace}-${step}`, fn) : fn();
}

/**
 * PostgREST `or` filter for "inside the window": arrived inside it OR was
 * scheduled for a day inside it — the same rule as `belongsInWindow`. Without
 * the second half a postponed order never appears on the day it was postponed
 * to. Values are quoted because ISO timestamps carry the PostgREST-reserved
 * "." and ":". Rides idx_orders_tenant_active_created and
 * idx_orders_scheduled_date (partial, scheduled rows only).
 */
function windowOrFilter(window: NonNullable<OrderWindow>): string {
    const fromIso = new Date(window.fromInstant).toISOString();
    const toIso = new Date(window.toInstant).toISOString();
    return (
        `and(created_at.gte."${fromIso}",created_at.lte."${toIso}"),` +
        `and(scheduled_date.gte.${window.fromDay},scheduled_date.lte.${window.toDay})`
    );
}

/** The list's rows: the tenant's live (not trashed, not archived) orders, inside the window when there is one. */
export function listQuery(client: SupabaseClient, tenantId: string, window: OrderWindow, columns: string, options?: { count: "exact"; head?: boolean }) {
    let q = client
        .from("orders")
        .select(columns, options)
        .eq("tenant_id", tenantId)
        .is("deleted_at", null)
        .eq("is_archived", false);
    if (window) q = q.or(windowOrFilter(window));
    return q;
}

/** Page `i` of the list, in the total order every list read uses; `withCount` also returns the window's exact row count. */
export function listPage(client: SupabaseClient, tenantId: string, window: OrderWindow, i: number, withCount = false) {
    return listQuery(client, tenantId, window, LIST_COLUMNS, withCount ? { count: "exact" } : undefined)
        .order("created_at", { ascending: false })
        // Tie-break on id: parallel pages over a non-unique sort key can
        // repeat or skip rows at page boundaries, and a skipped row is missing
        // from every count.
        .order("id", { ascending: false })
        .range(i * PAGE, i * PAGE + PAGE - 1);
}

/** Every live order in one of `statuses`, whatever day it arrived. Paged so a long tail never truncates at the server's row cap. */
export async function readAllInStatus(
    client: SupabaseClient, tenantId: string, statuses: readonly Order["status"][], columns = LIST_COLUMNS,
): Promise<Order[]> {
    const rows: Order[] = [];
    for (let i = 0; ; i++) {
        const page = await readPage(() =>
            listQuery(client, tenantId, null, columns)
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

/** Every row of settled list reads, normalized, in order. Throws the first error. */
export function pageRows(pages: ReadonlyArray<{ data: unknown; error: unknown }>): Order[] {
    const rows: Order[] = [];
    for (const { data, error } of pages) {
        if (error) throw error;
        if (Array.isArray(data)) {
            for (const row of data as Order[]) rows.push(normalizeOrder(row));
        }
    }
    return rows;
}

/**
 * A window of a week or less, whole: its first page with the exact count, then
 * the rest together, with `risk_data` unless `withRisk` is false.
 */
export async function readNarrowWindow(
    client: SupabaseClient,
    tenantId: string,
    window: NonNullable<OrderWindow>,
    opts: { trace?: string; withRisk?: boolean } = {},
): Promise<Order[]> {
    const _t = performance.now();

    // The first page carries the exact count, then the rest are read
    // together. A narrow window (the default view is one day) fits in that
    // first page, so the list costs one round trip, not a count HEAD and
    // then the page: on the critical path to the first card.
    //
    // Deliberately NOT a bare `.limit(n)`: truncating would leave the list
    // showing 1,000 rows while the status chips report the real total, i.e.
    // the list silently disagreeing with its own counts. The payload win
    // comes from the window being narrow, never from dropping rows the
    // merchant filtered for.
    const first = await traced(opts.trace, "first-page", () => readPage(() => listPage(client, tenantId, window, 0, true)));
    if (first.error) throw first.error;

    const totalRows = first.count ?? 0;
    const pageCount = Math.ceil(totalRows / PAGE);
    const rest = pageCount > 1
        ? await traced(opts.trace, "pages", () => Promise.all(
            Array.from({ length: pageCount - 1 }, (_, i) => readPage(() => listPage(client, tenantId, window, i + 1))),
        ), () => ({ pages: pageCount - 1 }))
        : [];
    const rows = tracedSync(opts.trace, "normalize", () => pageRows([first, ...rest]));

    diag.log(`[Diag:Repo] findWindow rows=${rows.length} pages=${pageCount} took=${(performance.now() - _t).toFixed(1)}ms`);
    return opts.withRisk === false ? rows : withRiskData(client, tenantId, rows, opts.trace);
}

/** The newest `updated_at` among the tenant's orders, archived and trashed included, or null when there are none. */
export async function readLatestUpdatedAt(client: SupabaseClient, tenantId: string): Promise<string | null> {
    const { data, error } = await client
        .from("orders")
        .select("updated_at")
        .eq("tenant_id", tenantId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw error;
    return (data as { updated_at: string | null } | null)?.updated_at ?? null;
}
