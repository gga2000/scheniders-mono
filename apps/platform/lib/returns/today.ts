import type { ReturnDestination } from "@/lib/returns/process-return";

/** One stock row a return (or its undo) wrote today (inventory_ledger). */
export interface ReturnLedgerRow {
    order_id: string;
    reason: string;
    created_at: string;
    orders: { order_id: string; customer_name: string };
}

/** A return the shop took in today and has not undone. */
export interface TodayReturn {
    orderId: string;
    orderNumber: string;
    customerName: string;
    /** When it was taken in (ISO). */
    at: string;
    /** Where its pieces went: back on the shelf, open box, damaged. */
    dests: ReturnDestination[];
}

const DESTS: readonly ReturnDestination[] = ["restock", "open_box", "write_off"];
/** process_return writes all of a return's rows in one go; undo_return reads them back the same way. */
const SAME_RETURN_MS = 1000;

/**
 * Today's returns from the stock rows they wrote (board idea b4): an order
 * whose newest `return:*` rows are newer than its newest undo is listed,
 * newest first, with where its pieces went in that last return.
 */
export function todayReturns(rows: readonly ReturnLedgerRow[]): TodayReturn[] {
    const byOrder = new Map<string, ReturnLedgerRow[]>();
    for (const row of rows) {
        const list = byOrder.get(row.order_id);
        if (list) list.push(row);
        else byOrder.set(row.order_id, [row]);
    }
    const out: TodayReturn[] = [];
    for (const [orderId, list] of byOrder) {
        const returns = list.filter((r) => r.reason.startsWith("return:"));
        if (returns.length === 0) continue;
        const lastReturn = Math.max(...returns.map((r) => Date.parse(r.created_at)));
        const undos = list.filter((r) => r.reason.startsWith("undo_return:")).map((r) => Date.parse(r.created_at));
        if (undos.length > 0 && Math.max(...undos) >= lastReturn) continue;
        const batch = returns.filter((r) => Date.parse(r.created_at) >= lastReturn - SAME_RETURN_MS);
        const dests = DESTS.filter((d) => batch.some((r) => r.reason === `return:${d}`));
        const first = list[0];
        out.push({
            orderId,
            orderNumber: first.orders.order_id,
            customerName: first.orders.customer_name,
            at: new Date(lastReturn).toISOString(),
            dests,
        });
    }
    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** The day card (board idea c4): parcels by where their pieces went; one parcel can count in two. */
export function dayTotals(returns: readonly TodayReturn[]): { parcels: number } & Record<ReturnDestination, number> {
    const totals = { parcels: returns.length, restock: 0, open_box: 0, write_off: 0 };
    for (const r of returns) for (const d of r.dests) totals[d] += 1;
    return totals;
}
