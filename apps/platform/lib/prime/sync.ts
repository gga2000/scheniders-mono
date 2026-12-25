import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { Order } from "@/types/order";
import { buildStatusUpdate, keepsReason } from "@/lib/orders/status-update";
import { resolveStatusForOrder } from "@/lib/order-status-machine";
import { PRIME_INFO_BATCH, type PrimeClient, type PrimeShipmentInfo } from "@/lib/prime/client";
import { primeDeliveredAsAsked } from "@/lib/prime/delivered-amount";
import { noticeDelivered, noticeParcelFlag, type PrimeNoticeOrder } from "@/lib/prime/notify";
import {
    type PrimeOrderAction,
    clearPrimeAttention,
    PRIME_CANCEL_BY_HAND,
    PRIME_ROAD_REASONS,
    PRIME_SETTLED_REASONS,
    primeOnTheRoad,
    primeParcelUnwanted,
    primeStatusAction,
    type PrimeAttentionReason,
    withAttention,
    withoutAttention,
    withPrimeAttention,
} from "@/lib/prime/status-map";
import { finishDayPatch, primeFinishedAt } from "@/lib/prime/finish-day";
import { PRIME_RETURNING } from "@/lib/prime/chip-state";
import { PRIME_HANDED_BACK_STEPS } from "@/lib/prime/track";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** Orders still out with the courier: the only ones Prime can still change. */
const OPEN_STATUSES: Order["status"][] = ["confirmed", "in_transit"];
/** Parcels of closed orders sent longer ago than this are left alone. A parcel whose order is still open is read whatever its age. */
const LOOKBACK_DAYS = 60;
/** Parcels are read every 15 minutes: after a gap this long, a delivery may have happened on another day. */
const LATE_READ_MS = 2 * 3_600_000;
/** Shown as who changed the order's status. */
import { PRIME_ACTOR } from "./actor";
export { PRIME_ACTOR };

type TrackedRow = {
    id: string;
    case_id: number;
    shipment_status: string | null;
    step_code: string | null;
    /** Our last read of this parcel; null when it was never read. */
    checked_at: string | null;
    orders: Pick<
        Order,
        | "id" | "order_id" | "customer_name" | "city" | "status" | "version" | "attention_reasons"
        | "price" | "delivery_fee" | "payment_status" | "is_return" | "is_replacement" | "is_gift" | "payer"
    >;
};

/** The order a Prime notice is about, as the notice reads it. */
type NoticeSource = { orders: Pick<Order, "id" | "order_id" | "customer_name" | "city"> };

/** What one parcel's read did: the order it moved (delivered, or flagged for a person and why). */
type Applied =
    | { kind: "delivered" }
    /** Prime had finished this refund or replacement before; our order caught up now, which is no news to announce. */
    | { kind: "flagged"; reason: PrimeAttentionReason }
    | { kind: "conflict" | "unchanged" | "moved" };

type SettledRow = {
    id: string;
    orders: Pick<Order, "id" | "status" | "version" | "attention_reasons">;
};

type RefusedCancelRow = { id: string; case_id: number; shipment_status: string | null; orders: SettledRow["orders"] & Pick<Order, "deleted_at"> };

export interface PrimeSyncOutcome {
    checked: number;
    delivered: number;
    flagged: number;
    /** Orders a person changed meanwhile; retried on the next run. */
    conflicts: number;
    /** Prime flags dropped from orders a person has since closed (a returned parcel the returns desk scanned in, say). */
    cleared: number;
    /** "Cancel with Prime by hand" flags dropped: Prime closed the case, or the order was reopened. */
    cancelsSettled: number;
    /** Returns the desk already took in whose step at Prime moved (readTakenInReturns). */
    takenInMoved: number;
    /** Delivered orders Prime has since turned into a return; a person decides (readDeliveredOrders). */
    deliveryReversed: number;
}

/** The columns a status read needs of a tracked shipment and its order. */
const TRACKED_SELECT =
    "id, case_id, shipment_status, step_code, checked_at, orders!inner(id, order_id, customer_name, city, status, version, attention_reasons, price, delivery_fee, payment_status, is_return, is_replacement, is_gift, payer)";

/** What a status read did to the parcels it read. */
type ReadCounts = Pick<PrimeSyncOutcome, "checked" | "delivered" | "flagged" | "conflicts">;

/**
 * Read Prime's status for a tenant's open shipments and apply it to the orders.
 * The new status is stored only after the order change landed, so a change
 * that lost a race with a person is tried again on the next run. Deliveries
 * are announced by announcePrimeDeliveries, not here.
 */
export async function syncPrimeTenant(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    stepNames: Map<string, string>,
): Promise<PrimeSyncOutcome> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    const rows = await trackedRows(db, tenantId);
    const now = new Date().toISOString();
    const read = await readAndApply(db, client, tenantId, rows, stepNames, now);
    const cleared = await settleClosedOrders(db, tenantId);
    const cancelsSettled = await settleRefusedCancels(db, client, tenantId, stepNames, now);
    const takenInMoved = await readTakenInReturns(db, client, tenantId, since, stepNames, now);
    const deliveryReversed = await readDeliveredOrders(db, client, tenantId, since, stepNames, now);
    await readReturningSales(db, client, tenantId, since, stepNames, now);
    return { ...read, cleared, cancelsSettled, takenInMoved, deliveryReversed };
}

/**
 * The same read for the cases Prime just told us about (its webhook), with
 * the same rules: only this tenant's orders.
 */
export async function syncPrimeCases(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    caseIds: readonly number[],
    stepNames: Map<string, string>,
): Promise<ReadCounts> {
    if (caseIds.length === 0) return { checked: 0, delivered: 0, flagged: 0, conflicts: 0 };
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    const rows = await trackedRows(db, tenantId, caseIds);
    const now = new Date().toISOString();
    const counts = await readAndApply(db, client, tenantId, rows, stepNames, now);
    await readTakenInReturns(db, client, tenantId, since, stepNames, now, caseIds);
    await readDeliveredOrders(db, client, tenantId, since, stepNames, now, caseIds);
    await readReturningSales(db, client, tenantId, since, stepNames, now, caseIds);
    return counts;
}

/**
 * One "delivered" line for every parcel delivered since the last one went
 * out: through the 15-minute read or one by one through Prime's webhook.
 * Run every 5 minutes, so a busy afternoon reads "12 orders delivered", not
 * twelve pushes. The rows are cleared after the line is written; a failed
 * write keeps them for the next run.
 */
export async function announcePrimeDeliveries(db: ServiceDb, tenantId: string, batchKey: string): Promise<number> {
    const { data, error } = await db
        .from("prime_shipments")
        .select("id, orders!inner(id, order_id, customer_name, city)")
        .eq("tenant_id", tenantId)
        .eq("orders.tenant_id", tenantId)
        .eq("delivery_unannounced", true);
    if (error) throw new Error(error.message);
    const rows = data as unknown as ({ id: string } & NoticeSource)[];
    if (rows.length === 0) return 0;

    await noticeDelivered(db, tenantId, rows.map((r) => noticeOrder(r)), batchKey);
    const { error: clearError } = await db
        .from("prime_shipments")
        .update({ delivery_unannounced: false })
        .eq("tenant_id", tenantId)
        .in("id", rows.map((r) => r.id));
    if (clearError) throw new Error(clearError.message);
    return rows.length;
}

/** Every row of a read, page by page: the API stops at 1,000 rows without an error. */
async function allRows<Row>(readPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<Row[]> {
    const rows = await fetchAllPages<unknown>(async (from, to) => {
        const { data, error } = await readPage(from, to);
        if (error) throw new Error(error.message);
        return { data, error: null };
    });
    return rows as Row[];
}

/** A tenant's shipments whose orders are still out with Prime, however long ago they were sent, optionally only some cases. */
async function trackedRows(db: ServiceDb, tenantId: string, caseIds?: readonly number[]): Promise<TrackedRow[]> {
    return allRows<TrackedRow>((from, to) => {
        const query = db
            .from("prime_shipments")
            .select(TRACKED_SELECT)
            .eq("tenant_id", tenantId)
            .eq("orders.tenant_id", tenantId)
            .in("orders.status", OPEN_STATUSES);
        return (caseIds ? query.in("case_id", [...caseIds]) : query).order("id").range(from, to);
    });
}

/** Our order delivered by Prime: a refund is a paid refund, never a sale. */
async function deliveredPatch(client: PrimeClient, row: TrackedRow, status: string | null): Promise<Partial<Order>> {
    const order = row.orders;
    // A sale's plain delivery is stamped by the database as it lands. The
    // other endings are often read late, and so is any parcel after an outage
    // or a parcel just found at Prime: those take Prime's own day.
    const readLately = row.checked_at !== null && Date.now() - Date.parse(row.checked_at) < LATE_READ_MS;
    const plain = readLately && status === "DELIVERED" && !order.is_return && !order.is_replacement;
    const day = plain ? {} : finishDayPatch(order, await primeFinishedAt(client, row.case_id));
    return {
        ...buildStatusUpdate(resolveStatusForOrder(order, "delivered"), { changedByName: PRIME_ACTOR, keepReason: keepsReason(order) }),
        ...day,
        ...clearPrimeAttention(order.attention_reasons),
    };
}

/** Reads Prime's status for the rows, applies it, and tells the store about each parcel Prime flagged. */
async function readAndApply(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    rows: TrackedRow[],
    stepNames: Map<string, string>,
    now: string,
): Promise<ReadCounts> {
    const byCase = new Map(rows.map((r) => [Number(r.case_id), r]));
    const counts: ReadCounts = { checked: 0, delivered: 0, flagged: 0, conflicts: 0 };

    for (let i = 0; i < rows.length; i += PRIME_INFO_BATCH) {
        const caseIds = rows.slice(i, i + PRIME_INFO_BATCH).map((r) => Number(r.case_id));
        const infos = await client.shipmentsInfo(caseIds);
        counts.checked += infos.length;

        for (const info of infos) {
            const row = byCase.get(info.caseid);
            if (!row) continue;
            const applied = await applyInfo(db, client, tenantId, row, info, stepNames, now);
            if (applied.kind === "delivered") counts.delivered += 1;
            else if (applied.kind === "flagged") {
                counts.flagged += 1;
                await noticeParcelFlag(db, tenantId, noticeOrder(row), applied.reason);
            } else if (applied.kind === "conflict") counts.conflicts += 1;
        }

        const { error: checkedError } = await db
            .from("prime_shipments")
            .update({ checked_at: now })
            .eq("tenant_id", tenantId)
            .in("case_id", caseIds);
        if (checkedError) throw new Error(checkedError.message);
    }
    return counts;
}

/** Where Prime says the parcel is. A line without its status is no news about it, never "no status any more". */
function reported(info: PrimeShipmentInfo, row: { shipment_status: string | null; step_code: string | null }): { status: string | null; step: string | null } {
    if (info.shipmentStatus === null) return { status: row.shipment_status, step: info.stepCode ?? row.step_code };
    return { status: info.shipmentStatus, step: info.stepCode ?? null };
}

async function applyInfo(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    row: TrackedRow,
    info: PrimeShipmentInfo,
    stepNames: Map<string, string>,
    now: string,
): Promise<Applied> {
    const { status, step } = reported(info, row);
    const order = row.orders;
    const newStatus = status !== row.shipment_status;
    // Judged on the amount Prime reports now, not on what we sent it.
    const done = primeDeliveredAsAsked(status, info.receiptAmtIqd, order);
    const action = done ? ({ kind: "deliver" } as const) : primeStatusAction(status, step);
    const flags = order.attention_reasons ?? [];
    if (!newStatus && step === row.step_code) return { kind: "unchanged" };

    let result: Applied = { kind: "moved" };
    if (newStatus && action.kind === "deliver") result = { kind: "delivered" };
    else if (action.kind === "flag") {
        const before = primeStatusAction(row.shipment_status, row.step_code);
        const sameReason = before.kind === "flag" && before.reason === action.reason;
        // Raised once: a step or status that says the same thing again is not a new problem.
        if (!sameReason || (newStatus && !flags.includes(action.reason))) result = { kind: "flagged", reason: action.reason };
    }

    let patch: Partial<Order> | null = null;
    if (result.kind === "delivered") {
        patch = await deliveredPatch(client, row, status);
    } else if (result.kind === "flagged") {
        patch = { needs_attention: true, attention_reasons: withPrimeAttention(order.attention_reasons, result.reason) };
    } else if (primeOnTheRoad(status, step)) {
        // The driver went out again: «call the customer» or «coming back» is no longer true.
        patch = withoutAttention(order.attention_reasons, PRIME_ROAD_REASONS);
    }
    if (patch) {
        const { data: written, error } = await db
            .from("orders")
            .update(patch)
            .eq("tenant_id", tenantId)
            .eq("id", order.id)
            .eq("version", order.version)
            .in("status", OPEN_STATUSES)
            .select("id");
        if (error) throw new Error(error.message);
        if (!written || written.length === 0) return { kind: "conflict" };
    }

    const { error } = await db
        .from("prime_shipments")
        .update({
            shipment_status: status,
            step_code: step,
            step_name: step ? (stepNames.get(step) ?? step) : null,
            shipment_charge: info.shipmentCharge ?? null,
            // What we sent stays until Prime reports its own amount.
            ...(typeof info.receiptAmtIqd === "number" ? { receipt_amount_iqd: info.receiptAmtIqd } : {}),
            status_changed_at: now,
            // Announced with the next "delivered" line (announcePrimeDeliveries).
            ...(result.kind === "delivered" ? { delivery_unannounced: true } : {}),
        })
        .eq("id", row.id);
    if (error) throw new Error(error.message);
    return result;
}

function noticeOrder(row: NoticeSource): PrimeNoticeOrder {
    return { id: row.orders.id, orderNumber: String(row.orders.order_id), customerName: row.orders.customer_name ?? null, city: row.orders.city ?? null };
}

/**
 * A Prime flag has done its job once a person closed the order: the returns
 * desk scanned the returned parcel in (rejected), or staff cancelled or
 * completed the order. Those flags are dropped here so the order does not
 * stay marked as needing attention forever. "Cancel with Prime by hand" is
 * not one of them: it is raised on a cancelled order (settleRefusedCancels).
 * Version-guarded like every other write; a lost race is retried next run.
 */
async function settleClosedOrders(db: ServiceDb, tenantId: string): Promise<number> {
    // No age limit: an order can be closed long after its parcel was sent, and
    // one whose flags were dropped is not read again.
    const rows = await allRows<SettledRow>((from, to) =>
        db
            .from("prime_shipments")
            .select("id, orders!inner(id, status, version, attention_reasons)")
            .eq("tenant_id", tenantId)
            .eq("orders.tenant_id", tenantId)
            .not("orders.status", "in", `(${OPEN_STATUSES.join(",")})`)
            .overlaps("orders.attention_reasons", [...PRIME_SETTLED_REASONS])
            .order("id")
            .range(from, to),
    );

    let cleared = 0;
    for (const row of rows) {
        const patch = clearPrimeAttention(row.orders.attention_reasons);
        if (!patch) continue;
        const { data: written, error: writeError } = await db
            .from("orders")
            .update(patch)
            .eq("tenant_id", tenantId)
            .eq("id", row.orders.id)
            .eq("version", row.orders.version)
            .select("id");
        if (writeError) throw new Error(writeError.message);
        if (written && written.length > 0) cleared += 1;
    }
    return cleared;
}

/**
 * Orders cancelled, or moved back before shipping, after Prime already had the
 * parcel carry "cancel with Prime by hand" until the case closes. Their shipments are read here (the
 * main sync reads open orders only): once Prime cancels, returns or delivers
 * the parcel, the flag goes. A delivery of a cancelled order is flagged as a
 * wrong status for a person, never applied. An order that is out again drops
 * the flag and the old refusal, so cancelling it once more is sent to Prime.
 */
async function settleRefusedCancels(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    stepNames: Map<string, string>,
    now: string,
): Promise<number> {
    const rows = await allRows<RefusedCancelRow>((from, to) =>
        db
            .from("prime_shipments")
            .select("id, case_id, shipment_status, orders!inner(id, status, version, attention_reasons, deleted_at)")
            .eq("tenant_id", tenantId)
            .eq("orders.tenant_id", tenantId)
            .not("cancel_refused_at", "is", null)
            .is("cancelled_at", null)
            .contains("orders.attention_reasons", [PRIME_CANCEL_BY_HAND])
            .order("id")
            .range(from, to),
    );

    let settled = 0;
    const stillCancelled = rows.filter((r) => primeParcelUnwanted(r.orders));
    for (const row of rows) {
        if (primeParcelUnwanted(row.orders)) continue;
        if (!(await writeOrder(db, tenantId, row.orders, withoutAttention(row.orders.attention_reasons, [PRIME_CANCEL_BY_HAND])))) continue;
        settled += 1;
        const { error: rowError } = await db.from("prime_shipments").update({ cancel_refused_at: null, push_error: null }).eq("tenant_id", tenantId).eq("id", row.id);
        if (rowError) throw new Error(rowError.message);
    }

    const byCase = new Map(stillCancelled.map((r) => [Number(r.case_id), r]));
    for (let i = 0; i < stillCancelled.length; i += PRIME_INFO_BATCH) {
        const infos = await client.shipmentsInfo(stillCancelled.slice(i, i + PRIME_INFO_BATCH).map((r) => Number(r.case_id)));
        for (const info of infos) {
            const row = byCase.get(info.caseid);
            if (!row) continue;
            const action = primeStatusAction(info.shipmentStatus, info.stepCode);
            // Still with Prime. A failed attempt is too: the driver holds the parcel and can try again.
            if (action.kind === "none" || (action.kind === "flag" && action.reason === "delivery_attempt_failed")) continue;
            // The select only reads orders that carry the flag, so there is always one to drop.
            const without = withoutAttention(row.orders.attention_reasons, [PRIME_CANCEL_BY_HAND]);
            if (!without) continue;
            const patch = action.kind === "deliver" ? (withAttention(without.attention_reasons, "delivery_wrong_status") ?? without) : without;
            if (!(await writeOrder(db, tenantId, row.orders, patch))) continue;
            settled += 1;
            const step = info.stepCode ?? null;
            const { error: rowError } = await db
                .from("prime_shipments")
                .update({
                    shipment_status: info.shipmentStatus,
                    step_code: step,
                    step_name: step ? (stepNames.get(step) ?? step) : null,
                    status_changed_at: now,
                    checked_at: now,
                })
                .eq("id", row.id);
            if (rowError) throw new Error(rowError.message);
        }
    }
    return settled;
}

/** A version-guarded attention write; true when it landed. */
async function writeOrder(
    db: ServiceDb,
    tenantId: string,
    order: Pick<Order, "id" | "version">,
    patch: { needs_attention: boolean; attention_reasons: string[] } | null,
): Promise<boolean> {
    if (!patch) return false;
    const { data, error } = await db
        .from("orders")
        .update(patch)
        .eq("tenant_id", tenantId)
        .eq("id", order.id)
        .eq("version", order.version)
        .select("id");
    if (error) throw new Error(error.message);
    return (data?.length ?? 0) > 0;
}

/** What says a delivered order was not delivered after all. A failed attempt does not: the driver still holds the parcel. */
const REVERSED_REASONS: ReadonlySet<PrimeAttentionReason> = new Set(["delivery_returning", "delivery_courier_cancelled"]);

/** What Prime reports for a parcel coming back, or closed by Prime after a failed delivery. */
const RETURN_STATUSES = [PRIME_RETURNING, "CNCL"];

type TakenInRow = { id: string; case_id: number; shipment_status: string | null; step_code: string | null };

/**
 * A return the desk took in (the order is rejected) stays open in Prime's
 * app until the store collects it there too. Its parcel is still read here,
 * for Prime's step only and never to change the order, so the desk can list
 * the returns still open at Prime and drop each one once Prime hands it back
 * (lib/prime/track PRIME_HANDED_BACK_STEPS). Returns the parcels that moved.
 */
async function readTakenInReturns(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    since: string,
    stepNames: Map<string, string>,
    now: string,
    caseIds?: readonly number[],
): Promise<number> {
    const handedBack = [...PRIME_HANDED_BACK_STEPS].join(",");
    const rows = await allRows<TakenInRow>((from, to) => {
        const query = db
            .from("prime_shipments")
            .select("id, case_id, shipment_status, step_code, orders!inner(status)")
            .eq("tenant_id", tenantId)
            .eq("orders.tenant_id", tenantId)
            .eq("orders.status", "rejected")
            .is("cancelled_at", null)
            .in("shipment_status", RETURN_STATUSES)
            .or(`step_code.is.null,step_code.not.in.(${handedBack})`)
            .gte("sent_at", since);
        return (caseIds ? query.in("case_id", [...caseIds]) : query).order("id").range(from, to);
    });

    const byCase = new Map(rows.map((r) => [Number(r.case_id), r]));
    let moved = 0;
    for (let i = 0; i < rows.length; i += PRIME_INFO_BATCH) {
        const batch = rows.slice(i, i + PRIME_INFO_BATCH).map((r) => Number(r.case_id));
        const infos = await client.shipmentsInfo(batch);
        for (const info of infos) {
            const row = byCase.get(info.caseid);
            if (!row) continue;
            const { status, step } = reported(info, row);
            if (status === row.shipment_status && step === row.step_code) continue;
            const { error: rowError } = await db
                .from("prime_shipments")
                .update({
                    shipment_status: status,
                    step_code: step,
                    step_name: step ? (stepNames.get(step) ?? step) : null,
                    status_changed_at: now,
                })
                .eq("tenant_id", tenantId)
                .eq("id", row.id);
            if (rowError) throw new Error(rowError.message);
            moved += 1;
        }
        const { error: checkedError } = await db
            .from("prime_shipments")
            .update({ checked_at: now })
            .eq("tenant_id", tenantId)
            .in("case_id", batch);
        if (checkedError) throw new Error(checkedError.message);
    }
    return moved;
}

type DeliveredRow = {
    id: string;
    case_id: number;
    shipment_status: string | null;
    step_code: string | null;
    orders: Pick<Order, "id" | "order_id" | "customer_name" | "city" | "version" | "attention_reasons">;
};

/**
 * A delivered order is not final until Prime pays for it: Prime can correct a
 * delivery to a return, and staff can mark an order delivered by hand while
 * the parcel is still out. Those parcels are read here until they are on a
 * payment. When Prime says one is coming back (or was cancelled), the order
 * is flagged "wrong status" and staff are told; the sale itself is never
 * undone by a read. The order is written first, so a write lost to a person's
 * change is tried again next run.
 */
function readDeliveredOrders(...args: ReadArgs): Promise<number> {
    return readAgainst({ status: "delivered", contradicts: (a) => a.kind === "flag" && REVERSED_REASONS.has(a.reason), notice: "delivery_returning" }, ...args);
}

/**
 * A sale staff set to "coming back" while its parcel is still out: read until
 * the piece is taken in, so the returns list knows where it is. When Prime
 * delivers it after all the order is flagged; the read never moves it.
 */
function readReturningSales(...args: ReadArgs): Promise<number> {
    return readAgainst({ status: "return_pending", contradicts: (a) => a.kind === "deliver", notice: null }, ...args);
}

type ReadArgs = [db: ServiceDb, client: PrimeClient, tenantId: string, since: string, stepNames: Map<string, string>, now: string, caseIds?: readonly number[]];

/** Reads the unpaid parcels of sales in one status, and flags "wrong status" where Prime says the opposite. */
async function readAgainst(
    { status: orderStatus, contradicts, notice }: {
        status: Order["status"];
        contradicts: (action: PrimeOrderAction) => boolean;
        /** What the store is told, beside the flag on the order. */
        notice: PrimeAttentionReason | null;
    },
    ...[db, client, tenantId, since, stepNames, now, caseIds]: ReadArgs
): Promise<number> {
    const rows = await allRows<DeliveredRow>((from, to) => {
        let query = db
            .from("prime_shipments")
            .select("id, case_id, shipment_status, step_code, orders!inner(id, order_id, customer_name, city, version, attention_reasons)")
            .eq("tenant_id", tenantId)
            .eq("orders.tenant_id", tenantId)
            .eq("orders.status", orderStatus)
            .is("cancelled_at", null)
            .is("payment_id", null)
            .gte("sent_at", since);
        // A refund waits in "return_pending" to be handed over: its own read moves it.
        if (orderStatus === "return_pending") query = query.not("orders.is_return", "is", true).not("orders.is_replacement", "is", true);
        return (caseIds ? query.in("case_id", [...caseIds]) : query).order("id").range(from, to);
    });

    const byCase = new Map(rows.map((r) => [Number(r.case_id), r]));
    let reversed = 0;
    for (let i = 0; i < rows.length; i += PRIME_INFO_BATCH) {
        const infos = await client.shipmentsInfo(rows.slice(i, i + PRIME_INFO_BATCH).map((r) => Number(r.case_id)));
        for (const info of infos) {
            const row = byCase.get(info.caseid);
            if (!row) continue;
            const { status, step } = reported(info, row);
            if (status === row.shipment_status && step === row.step_code) continue;

            const patch = contradicts(primeStatusAction(status, step)) ? withAttention(row.orders.attention_reasons, "delivery_wrong_status") : null;
            if (patch) {
                if (!(await writeOrder(db, tenantId, row.orders, patch))) continue;
                reversed += 1;
                if (notice) await noticeParcelFlag(db, tenantId, noticeOrder(row), notice);
            }
            const { error } = await db
                .from("prime_shipments")
                .update({
                    shipment_status: status,
                    step_code: step,
                    step_name: step ? (stepNames.get(step) ?? step) : null,
                    status_changed_at: now,
                    checked_at: now,
                })
                .eq("tenant_id", tenantId)
                .eq("id", row.id);
            if (error) throw new Error(error.message);
        }
    }
    return reversed;
}
