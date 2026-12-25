import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Order } from "@/types/order";
import { orderItemLabel } from "@/lib/orders/item-label";

/** What the courier takes back from the customer on one refund or replacement order. */
export interface AfterSalePickup {
    /** Order number of the sale this order undoes, e.g. "7616". */
    originalOrderNumber: string | null;
    /** Items to collect at the door; empty when the customer keeps everything. */
    items: { name: string; qty: number }[];
}

const rowSchema = z.object({
    order_id: z.string(),
    name: z.string(),
    variant_name: z.string().nullable(),
    qty: z.number(),
    expects_back: z.boolean(),
    original: z.object({ order_id: z.string() }).nullable(),
});

/**
 * The pickup lines of the refund and replacement orders among `orders`, keyed
 * by order uuid. Orders created before the after-sale lines existed have no
 * rows and are left out, so the caller falls back to the order's own items.
 */
export async function readAfterSalePickups(
    db: Pick<SupabaseClient, "from">,
    tenantId: string,
    orders: readonly Pick<Order, "id" | "is_return" | "is_replacement">[],
): Promise<Record<string, AfterSalePickup>> {
    const ids = orders.filter((o) => o.is_return || o.is_replacement).map((o) => o.id);
    if (ids.length === 0) return {};

    const { data, error } = await db
        .from("after_sale_items")
        .select("order_id, name, variant_name, qty, expects_back, original:orders!after_sale_items_original_order_id_fkey(order_id)")
        .eq("tenant_id", tenantId)
        .in("order_id", ids)
        .eq("direction", "back")
        .order("created_at", { ascending: true });
    if (error) throw error;

    const pickups: Record<string, AfterSalePickup> = {};
    for (const row of z.array(rowSchema).parse(data)) {
        const pickup = (pickups[row.order_id] ??= { originalOrderNumber: row.original?.order_id ?? null, items: [] });
        if (row.expects_back) pickup.items.push({ name: orderItemLabel(row), qty: row.qty });
    }
    return pickups;
}
