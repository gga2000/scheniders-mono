import { supabase } from "@/lib/supabase";
import type { Order } from "@/types/order";

export type ReturnDestination = "restock" | "open_box" | "write_off";

export interface ReturnItemDestination {
    product_id: string;
    /** The size or colour, when the line has one: its own stock moves. */
    variant_id?: string;
    quantity: number;
    /** Sold as open box: it comes back to the open-box pile, not to new stock. */
    is_open_box?: boolean;
    dest: ReturnDestination;
    /** Did not come back in the parcel (lib/returns/piece-count.ts); always a write-off. */
    missing?: boolean;
}

export interface ProcessReturnInput {
    orderId: string;
    tenantId: string | null;
    reasonLabel: string;
    changedByName: string;
    changedByAvatar?: string | null;
    destinations: ReturnItemDestination[];
}

/**
 * Atomically reject the order with a reason and route each item's goods
 * (restock / open_box / write_off). Reservation release is handled by the
 * reserve-model trigger on the orders table.
 */
export async function processReturn(input: ProcessReturnInput): Promise<void> {
    const { error } = await supabase.rpc("process_return", {
        _order_id: input.orderId,
        _tenant_id: input.tenantId,
        _reason_label: input.reasonLabel,
        _changed_by_name: input.changedByName,
        _changed_by_avatar: input.changedByAvatar ?? null,
        _destinations: input.destinations,
    });
    if (error) throw error;
}

export async function undoReturn(orderId: string, tenantId: string | null): Promise<void> {
    const { error } = await supabase.rpc("undo_return", {
        _order_id: orderId,
        _tenant_id: tenantId,
    });
    if (error) throw error;
}

/** The database refusing to reject a refund or replacement order that has after-sale lines. */
export function isAfterSaleRefusal(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const { message } = error as { message?: unknown };
    return typeof message === "string" && message.startsWith("process_return: after-sale order");
}

/** Which of these orders have after-sale lines (a refund or replacement, not the half of a split). */
export async function ordersWithAfterSaleLines(tenantId: string, orders: readonly Pick<Order, "id" | "is_return" | "is_replacement">[]): Promise<Set<string>> {
    const ids = orders.filter((o) => o.is_return || o.is_replacement).map((o) => o.id);
    if (ids.length === 0) return new Set();
    const { data, error } = await supabase
        .from("after_sale_items")
        .select("order_id")
        .eq("tenant_id", tenantId)
        .in("order_id", ids);
    if (error) throw error;
    return new Set((data ?? []).map((row) => row.order_id as string));
}
