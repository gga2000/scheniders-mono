import { supabase } from "@/lib/supabase";
import { orderRepository } from "@/lib/repositories/order-repository";
import { ordersWithAfterSaleLines } from "@/lib/returns/process-return";
import type { Order } from "@/types/order";

/** One order a scanned or typed number stands for. */
export interface FoundScan {
    order: Order;
    /** It has after-sale lines (a refund or replacement, not the half of a split). */
    afterSaleLines: boolean;
}

/** Still between the customer and the shop. */
const ON_THE_ROAD: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["in_transit", "return_pending"]);
/** Never left, called off, or its parcel is already back: nothing more comes with it. */
const DEAD: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["cancelled", "rejected", "refund_failed"]);

/** Which of these refunds and swaps still wait for a piece to be taken in. */
async function waitingForPiece(tenantId: string, ids: readonly string[]): Promise<Set<string>> {
    const { data, error } = await supabase
        .from("after_sale_items")
        .select("order_id")
        .eq("tenant_id", tenantId)
        .in("order_id", ids)
        .eq("direction", "back")
        .eq("expects_back", true)
        .is("disposition", null);
    if (error) throw error;
    return new Set((data ?? []).map((row) => row.order_id as string));
}

/**
 * The refunds and swaps of a sale whose parcel can be the one in hand: still
 * on the road, or with a piece nobody took in. Prime's label shows the first
 * sale's number on all of them.
 */
async function openAfterSaleOrders(tenantId: string, sale: Order): Promise<Order[]> {
    const { data, error } = await supabase.from("orders").select("id").eq("tenant_id", tenantId).eq("original_order_id", sale.id).is("deleted_at", null);
    if (error) throw error;
    const ids = (data ?? []).map((row) => row.id);
    if (ids.length === 0) return [];
    const orders = await orderRepository.findByIds(tenantId, ids);
    const afterSale = await ordersWithAfterSaleLines(tenantId, orders);
    const alive = orders.filter((o) => afterSale.has(o.id) && !DEAD.has(o.status));
    if (alive.length === 0) return [];
    const waiting = await waitingForPiece(tenantId, alive.map((o) => o.id));
    return alive.filter((o) => ON_THE_ROAD.has(o.status) || waiting.has(o.id));
}

/**
 * The orders a number at the returns desk stands for; none when nothing
 * matches. A sale's number is also on the labels of its refunds and swaps, so
 * those come first while one is open, and the sale stays only when it is
 * itself on the road: more than one answer means a person has to choose.
 * `exact` is for a number the app itself sent: that very order.
 */
export async function findScannedOrders(tenantId: string, ref: string, { exact = false }: { exact?: boolean } = {}): Promise<FoundScan[]> {
    if (exact) {
        const order = await orderRepository.findByOrderId(tenantId, ref);
        return order ? withLines(tenantId, [order]) : [];
    }
    // A code that is no order's number may be the serial number of the piece that came back.
    const order = (await orderRepository.findByScanRef(tenantId, ref)) ?? (await orderRepository.findBySerial(tenantId, ref));
    if (!order) return [];
    const isLabelNumber = order.order_id === ref && !order.is_return && !order.is_replacement;
    const open = isLabelNumber ? await openAfterSaleOrders(tenantId, order) : [];
    if (open.length === 0) return withLines(tenantId, [order]);
    return withLines(tenantId, ON_THE_ROAD.has(order.status) ? [...open, order] : open);
}

async function withLines(tenantId: string, orders: readonly Order[]): Promise<FoundScan[]> {
    const lines = await ordersWithAfterSaleLines(tenantId, orders);
    return orders.map((order) => ({ order, afterSaleLines: lines.has(order.id) }));
}
