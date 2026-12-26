import { z } from "zod";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { PrimeClient } from "@/lib/prime/client";
import type { PrimeConnection } from "@/lib/prime/connection";
import { giftPaidBySender } from "@scheniders/shared";
import { doorCashAmounts, isPrepaid } from "@/lib/order-money";
import { resolveStatusForOrder } from "@/lib/order-status-machine";
import { pricePatch } from "@/lib/orders/order-total";
import { buildStatusUpdate } from "@/lib/orders/status-update";
import { finishDayPatch, primeFinishedAt } from "@/lib/prime/finish-day";
import { PRIME_STATEMENTS_PAGE, primeFeeDiffers, primeRowClosable, type PrimeStatement, type PrimeStatementRow, type PrimeStatementSummary } from "@/lib/prime/statement";
import { matchPrimeCases, primeStatementEntry } from "@/lib/prime/statement-load";
import { PRIME_ACTOR } from "@/lib/prime/actor";
import { clearPrimeAttention, withoutAttention } from "@/lib/prime/status-map";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** How a payment's parcels matched our orders when it was last checked. */
export type PrimePaymentCheck = Pick<PrimeStatementSummary, "parcels" | "matched" | "different" | "unknown" | "diff">;

/** A payment already closed in our books: approved here, or imported from Prime's PDF. */
export interface PrimeApproval {
    at: string;
    source: "app" | "pdf";
    /** Its row in the delivery history: what an undo takes back. */
    importId: string;
    /** How many orders it closed. */
    closed: number;
}

const UNIQUE_VIOLATION = "23505";

/** What prime_approve_payment answers. */
const approvedSchema = z.object({ import_id: z.string(), completed: z.coerce.number() });

/** Remembers how a payment matched, so the list can show it without asking Prime again. */
export async function savePrimePaymentCheck(db: ServiceDb, tenantId: string, paymentId: number, summary: PrimeStatementSummary): Promise<void> {
    const { error } = await db.from("prime_payment_checks").upsert(
        {
            tenant_id: tenantId,
            payment_id: paymentId,
            parcels: summary.parcels,
            matched: summary.matched,
            different: summary.different,
            unknown: summary.unknown,
            diff: summary.diff,
            checked_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id,payment_id" },
    );
    if (error) throw new Error(error.message);
}

export async function loadPrimePaymentChecks(db: ServiceDb, tenantId: string, paymentIds: readonly number[]): Promise<Map<number, PrimePaymentCheck>> {
    const checks = new Map<number, PrimePaymentCheck>();
    if (paymentIds.length === 0) return checks;
    const { data, error } = await db
        .from("prime_payment_checks")
        .select("payment_id, parcels, matched, different, unknown, diff")
        .eq("tenant_id", tenantId)
        .in("payment_id", [...paymentIds]);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
        checks.set(Number(row.payment_id), {
            parcels: row.parcels,
            matched: row.matched,
            different: row.different,
            unknown: row.unknown,
            diff: Number(row.diff),
        });
    }
    return checks;
}

/**
 * The payments already closed in our books. A Prime payment's id is the
 * receipt number on its PDF, so a payment imported from the PDF counts too
 * and is not closed a second time here. Rolled-back imports do not count.
 */
export async function loadPrimeApprovals(db: ServiceDb, tenantId: string, paymentIds: readonly number[]): Promise<Map<number, PrimeApproval>> {
    const approvals = new Map<number, PrimeApproval>();
    if (paymentIds.length === 0) return approvals;
    const { data, error } = await db
        .from("delivery_imports")
        .select("id, receipt_number, confirmed_at, created_at, processed_count, source:raw_data->>source")
        .eq("tenant_id", tenantId)
        .in("receipt_number", paymentIds.map(String))
        .in("status", ["confirmed", "completed"]);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
        const id = Number(row.receipt_number);
        const at = row.confirmed_at ?? row.created_at;
        if (!Number.isFinite(id) || !at) continue;
        const approval: PrimeApproval = { at, source: row.source === "prime_api" ? "app" : "pdf", importId: row.id, closed: Number(row.processed_count ?? 0) };
        const known = approvals.get(id);
        // The approval made here wins over an earlier PDF of the same payment.
        if (!known || approval.source === "app") approvals.set(id, approval);
    }
    return approvals;
}

/** A payment's parcels against our orders, remembered for the list. */
async function checkPayment(db: ServiceDb, client: PrimeClient, tenantId: string, connection: PrimeConnection, paymentId: number): Promise<PrimeStatement> {
    const cases = await client.paymentCases(connection.merchantLoginId, paymentId);
    const statement = await matchPrimeCases(db, tenantId, cases);
    await savePrimePaymentCheck(db, tenantId, paymentId, statement.summary);
    return statement;
}

/**
 * Whether Prime lists this payment among the merchant's own. The payment
 * number comes from the request, and Prime's parcel read is not known to
 * check who owns it, so it is never asked about a number that is not theirs.
 */
export async function isOwnPrimePayment(client: PrimeClient, connection: PrimeConnection, paymentId: number): Promise<boolean> {
    const receipts = await client.paymentReceipts(connection.merchantLoginId, 0, PRIME_STATEMENTS_PAGE);
    return receipts.some((r) => r.id === paymentId);
}

/** One payment laid against our orders, remembered for the list, with whether it is already closed. */
export async function loadPrimePayment(db: ServiceDb, client: PrimeClient, tenantId: string, connection: PrimeConnection, paymentId: number) {
    const statement = await checkPayment(db, client, tenantId, connection, paymentId);
    const approval = (await loadPrimeApprovals(db, tenantId, [paymentId])).get(paymentId) ?? null;
    return { statement, approval };
}

/** The name a person goes by, for the record of what they did. */
export async function actorName(db: ServiceDb, userId: string): Promise<string | null> {
    const { data, error } = await db.from("user_profiles").select("display_name").eq("id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    return (data as { display_name: string | null } | null)?.display_name ?? null;
}

/** How many parcels' histories are read from Prime at once. */
const HISTORY_BATCH = 5;

/** The day Prime finished each parcel the approval moves straight from the road; a delivered order already has its day. */
async function finishDays(client: PrimeClient, rows: readonly PrimeStatementRow[]): Promise<Map<string, string>> {
    const days = new Map<string, string>();
    const onTheRoad = rows.filter((r) => primeRowClosable(r) && r.ours?.status === "in_transit");
    for (let i = 0; i < onTheRoad.length; i += HISTORY_BATCH) {
        await Promise.all(
            onTheRoad.slice(i, i + HISTORY_BATCH).map(async (row) => {
                const at = row.caseId === null ? null : await primeFinishedAt(client, row.caseId);
                if (at && row.ours) days.set(row.ours.orderId, at);
            }),
        );
    }
    return days;
}

export type PrimeApproveOutcome =
    | { kind: "approved"; completed: number; importId: string }
    | { kind: "already"; approval: PrimeApproval }
    | { kind: "unknown_payment" };

/**
 * Closes a Prime payment in our books: its matched parcels' orders move from
 * delivered to completed, in one database transaction that also records the
 * payment in the delivery history (where it can be rolled back). Prime's
 * fees are not booked as an expense: the store already counts its courier
 * cost on every delivered order. Parcels that differ, or are not ours, are
 * listed but left alone. A payment approved here before can be approved again
 * once such a parcel has been settled: only the orders still open move, on
 * the same history record. A parcel closed straight from the road counts on
 * the day Prime finished it, not on the day of the approval.
 */
export async function approvePrimePayment(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    connection: PrimeConnection,
    paymentId: number,
    userId: string,
): Promise<PrimeApproveOutcome> {
    const known = (await loadPrimeApprovals(db, tenantId, [paymentId])).get(paymentId);
    if (known?.source === "pdf") return { kind: "already", approval: known };

    const receipt = (await client.paymentReceipts(connection.merchantLoginId, 0, PRIME_STATEMENTS_PAGE)).find((r) => r.id === paymentId);
    if (!receipt) return { kind: "unknown_payment" };
    const entry = primeStatementEntry(receipt);

    const statement = await checkPayment(db, client, tenantId, connection, paymentId);
    if (known && !statement.rows.some(primeRowClosable)) return { kind: "already", approval: known };
    const days = await finishDays(client, statement.rows);
    const rows = statement.rows.map((row) => ({
        order_id: row.ours?.orderId ?? null,
        case_id: row.caseId !== null ? String(row.caseId) : row.receipt,
        collect: row.primeCollect,
        fee: row.primeFee,
        net: row.primeNet,
        kind: row.kind,
        status: row.ours?.status ?? null,
        diff: row.diff,
        ...(row.ours && days.has(row.ours.orderId) ? { finished_at: days.get(row.ours.orderId) } : {}),
    }));

    const { data, error } = await db.rpc("prime_approve_payment", {
        p_tenant_id: tenantId,
        p_payment_id: paymentId,
        p_user_id: userId,
        p_changed_by: (await actorName(db, userId)) ?? "",
        p_amount: entry.amount,
        p_paid_at: entry.at,
        p_rows: rows,
    });
    if (error?.code === UNIQUE_VIOLATION) {
        const approval = (await loadPrimeApprovals(db, tenantId, [paymentId])).get(paymentId);
        if (approval) return { kind: "already", approval };
    }
    if (error) throw new Error(error.message);
    const done = approvedSchema.parse(data);
    return { kind: "approved", completed: done.completed, importId: done.import_id };
}

export type PrimeAcceptPriceOutcome =
    | { kind: "accepted"; price: number }
    | { kind: "not_on_payment" }
    | { kind: "same" }
    | { kind: "prepaid" }
    | { kind: "pays_customer" }
    | { kind: "conflict" };

/** Order statuses that say the parcel is still out with Prime. */
const OPEN_ORDER_STATUSES: ReadonlySet<string> = new Set(["confirmed", "in_transit"]);

/** The order's parcel when Prime reported it delivered at a new price; null otherwise. */
async function newPriceDelivery(db: ServiceDb, tenantId: string, orderId: string): Promise<{ caseId: number } | null> {
    const { data, error } = await db
        .from("prime_shipments")
        .select("case_id")
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .eq("shipment_status", "DELIVERED_CHANGE_PRICE")
        .is("cancelled_at", null)
        .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { caseId: Number(data.case_id) } : null;
}

/**
 * Takes the amount Prime collected for one parcel of a payment as the order's
 * price (Prime's collection is the order's price plus its delivery fee), so
 * the parcel matches. Read from Prime again here, never from the request.
 * A "delivered at a new price" flag on the order has then done its job, and
 * an order that was only waiting for this answer is delivered on the day
 * Prime finished it.
 */
export async function acceptPrimePrice(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    connection: PrimeConnection,
    paymentId: number,
    orderId: string,
): Promise<PrimeAcceptPriceOutcome> {
    if (!(await isOwnPrimePayment(client, connection, paymentId))) return { kind: "not_on_payment" };
    const cases = await client.paymentCases(connection.merchantLoginId, paymentId);
    const before = await matchPrimeCases(db, tenantId, cases);
    const row = before.rows.find((r) => r.ours?.orderId === orderId);
    if (!row?.ours || row.ours.collect === null) return { kind: "not_on_payment" };
    if (row.primeCollect === row.ours.collect || row.kind === "match") return { kind: "same" };

    const { data: order, error } = await db
        .from("orders")
        .select("id, status, items, price, discount_amount, delivery_fee, payment_status, is_return, is_replacement, is_gift, payer, version, attention_reasons, delivery_note")
        .eq("tenant_id", tenantId)
        .eq("id", orderId)
        .is("deleted_at", null)
        .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) return { kind: "not_on_payment" };
    if (isPrepaid(order.payment_status) || giftPaidBySender(order)) return { kind: "prepaid" };
    // Where the driver pays the customer, Prime's collection is the 1 IQD
    // placeholder, not the order's price: taking it would turn a refund into
    // a +1 IQD order (Money M4-01).
    if (doorCashAmounts(order).pay > 0) return { kind: "pays_customer" };

    const price = row.primeCollect - Math.round(Number(order.delivery_fee) || 0);
    if (price < 0) return { kind: "not_on_payment" };
    const note = `Prime payment #${paymentId}: price ${Math.round(Number(order.price) || 0)} → ${price}`;
    const delivered = OPEN_ORDER_STATUSES.has(String(order.status)) ? await newPriceDelivery(db, tenantId, orderId) : null;
    const { data: written, error: writeError } = await db
        .from("orders")
        .update({
            ...pricePatch(order, price),
            delivery_note: order.delivery_note ? `${order.delivery_note} | ${note}` : note,
            ...(delivered
                ? {
                      ...buildStatusUpdate(resolveStatusForOrder(order, "delivered"), { changedByName: PRIME_ACTOR }),
                      ...finishDayPatch(order, await primeFinishedAt(client, delivered.caseId)),
                      ...clearPrimeAttention(order.attention_reasons),
                  }
                : withoutAttention(order.attention_reasons, ["delivery_price_changed"])),
        })
        .eq("tenant_id", tenantId)
        .eq("id", orderId)
        .eq("version", order.version)
        .select("id");
    if (writeError) throw new Error(writeError.message);
    if (!written || written.length === 0) return { kind: "conflict" };

    await savePrimePaymentCheck(db, tenantId, paymentId, (await matchPrimeCases(db, tenantId, cases)).summary);
    return { kind: "accepted", price };
}

export type PrimeAcceptFeeOutcome =
    | { kind: "fee_accepted"; fee: number }
    | { kind: "not_on_payment" }
    | { kind: "same" }
    | { kind: "conflict" };

/**
 * Takes the fee Prime charged for one parcel of a payment as that parcel's
 * fee, so the parcel matches and the payment can close it. The parcel's fee
 * is also what Finances counts as its delivery cost, so the books then hold
 * what was really paid. Read from Prime again here, never from the request,
 * and written only over the fee the answer was compared with.
 */
export async function acceptPrimeFee(
    db: ServiceDb,
    client: PrimeClient,
    tenantId: string,
    connection: PrimeConnection,
    paymentId: number,
    orderId: string,
): Promise<PrimeAcceptFeeOutcome> {
    if (!(await isOwnPrimePayment(client, connection, paymentId))) return { kind: "not_on_payment" };
    const cases = await client.paymentCases(connection.merchantLoginId, paymentId);
    const before = await matchPrimeCases(db, tenantId, cases);
    const row = before.rows.find((r) => r.ours?.orderId === orderId);
    if (!row?.ours || row.caseId === null || row.ours.fee === null) return { kind: "not_on_payment" };
    if (!primeFeeDiffers(row)) return { kind: "same" };

    const { data: written, error } = await db
        .from("prime_shipments")
        .update({ shipment_charge: row.primeFee })
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId)
        .eq("case_id", row.caseId)
        .eq("shipment_charge", row.ours.fee)
        .select("id");
    if (error) throw new Error(error.message);
    if (!written || written.length === 0) return { kind: "conflict" };

    await savePrimePaymentCheck(db, tenantId, paymentId, (await matchPrimeCases(db, tenantId, cases)).summary);
    return { kind: "fee_accepted", fee: row.primeFee };
}
