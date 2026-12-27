import type { Order } from "@/types/order";

// =============================================
// ORDER STATUS CHIPS
//
// One table says what each status chip on /orders means. The list filter
// (`filterOrders`) and the chip counts (`countOrderChips`) both read it, so the
// number on a chip and the length of the list it opens are the same predicate
// applied to the same rows: they cannot disagree.
//
// They used to be two definitions. The list filtered in useOrderFilters, the
// chips came from `get_orders_aggregates`, and the two differed for completed,
// refunds, refunded, refund pending and replacements (2026-10-18, tenant b5c4:
// completed 3104 vs 3019, refunded 0 vs 53). The RPC is now only used where a
// figure is not a count of a list the page can open.
// =============================================

/** Every chip the status row renders (components/orders/sticky-filter-bar.tsx), in order. */
export const ORDER_CHIP_IDS = [
    "all", "new", "contacted", "confirmed", "in_transit", "pending_checkout", "delivered",
    "completed", "cancelled", "rejected", "refunds", "refunded", "refund_pending",
    "replacements", "suspended", "no_response",
] as const;

export type OrderChipId = (typeof ORDER_CHIP_IDS)[number];
export type OrderChipCounts = Record<OrderChipId, number>;

/** The words on each chip, the same on the computer's row and the phone's. */
export const ORDER_CHIP_LABEL_KEYS: { readonly [K in OrderChipId]: string } = {
    all: "orders.status.all",
    new: "orders.status.new",
    contacted: "orders.status.contacted",
    confirmed: "orders.status.confirmed",
    in_transit: "orders.status.inTransit",
    pending_checkout: "orders.status.pendingCheckout",
    delivered: "orders.status.delivered",
    completed: "orders.status.completed",
    cancelled: "orders.status.cancelled",
    rejected: "orders.status.rejected",
    refunds: "orders.chip.refunds",
    refunded: "orders.chip.refunded",
    refund_pending: "orders.chip.refundPending",
    replacements: "orders.chip.replacements",
    suspended: "orders.status.suspended",
    no_response: "orders.status.noResponse",
};

/** The chips that are always on the row; the others come after them. */
export const MAIN_ORDER_CHIP_IDS = ["all", "new", "contacted", "confirmed", "in_transit", "pending_checkout", "delivered", "completed"] as const satisfies readonly OrderChipId[];

/**
 * Colours of the chips that are not an order status of their own, or whose
 * order badge is grey. For the status row only; order badges keep theirs.
 */
export const ORDER_CHIP_COLOURS: Partial<Record<OrderChipId, string>> = {
    refunds: "bg-violet-200 text-violet-900",
    refunded: "bg-purple-100 text-purple-800",
    refund_pending: "bg-fuchsia-200 text-fuchsia-900",
    replacements: "bg-cyan-200 text-cyan-900",
    suspended: "bg-indigo-200 text-indigo-900",
    no_response: "bg-lime-200 text-lime-900",
};

/** The row fields a chip predicate may read. Pinned by order-chips.test.ts and order-columns.test.ts. */
export const CHIP_PREDICATE_FIELDS = ["status", "refund_status", "is_replacement", "is_return", "order_id"] as const satisfies readonly (keyof Order)[];

/**
 * What a chip predicate reads, loose enough for any row that carries those
 * fields (an Orders row, a Reports row), so every page that counts by status
 * applies these rules rather than its own copy.
 */
export interface ChipRow {
    status: string;
    refund_status?: string | null;
    is_replacement?: boolean | null;
    is_return?: boolean | null;
    order_id?: string | null;
}

/** A replacement order: flagged, or numbered with the RPL- prefix (rows created before the flag existed). */
export function isReplacementOrder(o: Pick<ChipRow, "is_replacement" | "order_id">): boolean {
    return o.is_replacement === true || o.order_id?.startsWith("RPL-") === true;
}

const refundOf = (o: ChipRow) => o.refund_status ?? "none";

export const ORDER_CHIP_PREDICATES: { readonly [K in OrderChipId]: (o: ChipRow) => boolean } = {
    all: () => true,
    new: (o) => o.status === "new",
    contacted: (o) => o.status === "contacted",
    // A return awaiting pickup is confirmed work for the courier.
    confirmed: (o) => o.status === "confirmed" || o.status === "return_pending",
    in_transit: (o) => o.status === "in_transit",
    pending_checkout: (o) => o.status === "pending_checkout",
    delivered: (o) => o.status === "delivered",
    // Owner decision (default): genuine sales only. Refunded, refund-pending and
    // replacement orders live in their own chips.
    completed: (o) => {
        const refund = refundOf(o);
        return o.status === "completed" && refund !== "refunded" && refund !== "pending" && !isReplacementOrder(o);
    },
    cancelled: (o) => o.status === "cancelled",
    rejected: (o) => o.status === "rejected",
    // Owner decision (default): every return transaction, at any point in its
    // lifecycle — the same rule as the `orderType: 'refund'` and `isReturn` filters.
    refunds: (o) => o.is_return === true,
    // Fully or partly refunded originals. A partly refunded order is still a
    // sale (net of the refund), so it also stays in "completed".
    refunded: (o) => refundOf(o) === "refunded" || refundOf(o) === "partial",
    refund_pending: (o) => refundOf(o) === "pending",
    replacements: isReplacementOrder,
    suspended: (o) => o.status === "suspended",
    no_response: (o) => o.status === "no_response",
};

const CHIP_ID_SET: ReadonlySet<string> = new Set(ORDER_CHIP_IDS);

export function isOrderChipId(s: string): s is OrderChipId {
    return CHIP_ID_SET.has(s);
}

/** All 16 chip counts in one pass. `counts[c] === rows.filter(ORDER_CHIP_PREDICATES[c]).length`. */
export function countOrderChips(rows: readonly ChipRow[]): OrderChipCounts {
    const counts = Object.fromEntries(ORDER_CHIP_IDS.map((id) => [id, 0])) as OrderChipCounts;
    for (const row of rows) {
        for (const id of ORDER_CHIP_IDS) {
            if (ORDER_CHIP_PREDICATES[id](row)) counts[id]++;
        }
    }
    return counts;
}
