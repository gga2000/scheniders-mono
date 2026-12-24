import { supabase } from "@/lib/supabase";

/**
 * The refunds and replacements whose pieces came from this replacement. They
 * hang on the first sale (orders.original_order_id); only their lines name
 * the swap they came from.
 */
export async function ordersMadeFrom(tenantId: string, orderId: string): Promise<string[]> {
    const { data, error } = await supabase
        .from("after_sale_items")
        .select("order_id")
        .eq("tenant_id", tenantId)
        .eq("original_order_id", orderId)
        .eq("direction", "back");
    if (error) throw error;
    return [...new Set(((data ?? []) as { order_id: string }[]).map((r) => r.order_id))];
}
