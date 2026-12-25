import type { PrimeManifestCase } from "@/lib/prime/client";
import { PRIME_PAY_PLACEHOLDER_IQD } from "@/lib/prime/pay-placeholder";

/** How many of Prime's newest payments the statements tab lists. */
export const PRIME_STATEMENTS_PAGE = 20;

/** What our books expect for one parcel Prime carried. */
export interface PrimeStatementOurs {
    orderId: string;
    orderNumber: string;
    customerName: string | null;
    /** What our books expect Prime to collect: the order's cash on delivery now. */
    collect: number | null;
    /** Prime's fee as Prime last told us (shipments-info), or null if never read. */
    fee: number | null;
    /** The order's status in our books. */
    status: string;
    /** Sent through the link, so Prime can be asked about it from here. */
    linked: boolean;
    /** The driver pays the customer on this parcel, so Prime carries the 1 IQD placeholder, not a price. */
    paysCustomer?: boolean;
}

export type PrimeStatementKind = "match" | "different" | "unknown";

export interface PrimeStatementRow {
    caseId: number | null;
    receipt: string | null;
    ours: PrimeStatementOurs | null;
    primeCollect: number;
    primeFee: number;
    /** What Prime pays for this parcel: collected minus its fee. */
    primeNet: number;
    /** Prime's net minus the net our books expect; 0 on a match, null for a parcel we cannot place. */
    diff: number | null;
    kind: PrimeStatementKind;
}

export interface PrimeStatementSummary {
    parcels: number;
    matched: number;
    different: number;
    unknown: number;
    collect: number;
    fees: number;
    net: number;
    /** Sum of the per-parcel differences (Prime paid this much more, or less when negative). */
    diff: number;
}

export interface PrimeStatement {
    rows: PrimeStatementRow[];
    summary: PrimeStatementSummary;
}

const whole = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 0);

/**
 * Whether Prime's amount is what our books expect at the door. Where the
 * driver pays the customer, Prime may still carry the 1 IQD placeholder we
 * sent: nothing was collected, and it matches (Money M4-01).
 */
export function primeCollectedAsExpected(ours: Pick<PrimeStatementOurs, "collect" | "paysCustomer">, primeCollect: number): boolean {
    return primeCollect === ours.collect || (ours.paysCustomer === true && primeCollect === PRIME_PAY_PLACEHOLDER_IQD);
}

/**
 * Lays a Prime payment manifest against our orders. Each parcel is placed by
 * its case id (the shipment we created), else by its receipt (our order
 * number). A parcel matches when Prime collected what we asked and charged
 * the fee it quoted; when it never quoted one, the collection alone decides.
 */
export function matchPrimeStatement(
    cases: readonly PrimeManifestCase[],
    byCase: ReadonlyMap<number, PrimeStatementOurs>,
    byReceipt: ReadonlyMap<string, PrimeStatementOurs>,
): PrimeStatement {
    const summary: PrimeStatementSummary = { parcels: 0, matched: 0, different: 0, unknown: 0, collect: 0, fees: 0, net: 0, diff: 0 };
    const rows = cases.map((c): PrimeStatementRow => {
        const caseId = c.caseid ?? null;
        const receipt = c.custReceiptNoOri?.trim() || null;
        const ours = (caseId !== null ? byCase.get(caseId) : undefined) ?? (receipt !== null ? byReceipt.get(receipt) : undefined) ?? null;
        const primeCollect = whole(c.receiptAmtIqd);
        const primeFee = whole(c.shipmentCharge);
        // Where the driver pays the customer, Prime's figure is the 1 IQD
        // placeholder: nothing was collected, and it matches (Money M4-01).
        const placeholder = ours?.paysCustomer === true && primeCollect === PRIME_PAY_PLACEHOLDER_IQD;
        const collected = placeholder ? 0 : primeCollect;
        const primeNet = collected - primeFee;

        summary.parcels += 1;
        summary.collect += collected;
        summary.fees += primeFee;
        summary.net += primeNet;

        if (!ours || ours.collect === null) {
            summary.unknown += 1;
            return { caseId, receipt, ours, primeCollect, primeFee, primeNet, diff: null, kind: "unknown" };
        }
        const expectedNet = (placeholder ? 0 : whole(ours.collect)) - (ours.fee === null ? primeFee : whole(ours.fee));
        const diff = primeNet - expectedNet;
        const kind: PrimeStatementKind = diff === 0 && (ours.fee === null || whole(ours.fee) === primeFee) ? "match" : "different";
        if (kind === "match") summary.matched += 1;
        else summary.different += 1;
        summary.diff += diff;
        return { caseId, receipt, ours, primeCollect, primeFee, primeNet, diff, kind };
    });
    return { rows, summary };
}

/** Order statuses that say the parcel did not reach the customer. */
const NOT_DELIVERED = new Set(["rejected", "return_pending", "cancelled", "refund_failed"]);

/**
 * Prime paid for a parcel (it collected cash) while our order says it was
 * rejected, is coming back or was cancelled: someone's books are wrong, and
 * a statement approval must not close it quietly.
 */
export function primePaidButNotDelivered(row: Pick<PrimeStatementRow, "primeCollect" | "ours">): boolean {
    return row.primeCollect > 0 && row.ours !== null && NOT_DELIVERED.has(row.ours.status);
}

/** Whether approving the payment closes this parcel's order: it matched and the order is still open or not yet paid. */
export function primeRowClosable(row: Pick<PrimeStatementRow, "kind" | "ours">): boolean {
    return row.kind === "match" && (row.ours?.status === "in_transit" || row.ours?.status === "delivered");
}

type RowMoney = Pick<PrimeStatementRow, "primeCollect" | "primeFee" | "ours">;

/** Prime collected another amount than our books expect for this parcel (the 1 IQD placeholder of a parcel that pays the customer is no amount). */
export function primeCollectDiffers(row: RowMoney): boolean {
    const { ours, primeCollect } = row;
    if (!ours || ours.collect === null || primeCollect === ours.collect) return false;
    return !(ours.paysCustomer === true && primeCollect === PRIME_PAY_PLACEHOLDER_IQD);
}

/** Prime charged another fee than it quoted for this parcel. */
export function primeFeeDiffers(row: RowMoney): boolean {
    return row.ours !== null && row.ours.fee !== null && row.primeFee !== row.ours.fee;
}

/** How many orders approving this statement closes: its matched parcels whose order is still open. */
export function primeClosableCount(rows: readonly Pick<PrimeStatementRow, "kind" | "ours">[]): number {
    return rows.filter(primeRowClosable).length;
}
