import type { SupabaseClient } from "@supabase/supabase-js";
import { inTransitSince, type InTransitRow, type TransitHistoryRow } from "@/lib/orders/stuck-in-transit";

const PAGE = 1000;
/** Ids go in the request URL; chunks keep each one well under the gateway's URL limit. */
const ID_CHUNK = 150;

/** When each of the shop's live in-transit orders went out, whatever day it was made. Read as the client's user. */
export async function readInTransitSince(client: SupabaseClient, tenantId: string): Promise<Map<string, string>> {
    const orders: InTransitRow[] = [];
    for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await client
            .from("orders")
            .select("id, updated_at")
            .eq("tenant_id", tenantId)
            .eq("status", "in_transit")
            .is("deleted_at", null)
            .eq("is_archived", false)
            .order("id")
            .range(offset, offset + PAGE - 1);
        if (error) throw error;
        orders.push(...((data ?? []) as InTransitRow[]));
        if (!data || data.length < PAGE) break;
    }

    const chunks = Array.from({ length: Math.ceil(orders.length / ID_CHUNK) }, (_, i) => orders.slice(i * ID_CHUNK, (i + 1) * ID_CHUNK));
    const history = await Promise.all(
        chunks.map(async (part) => {
            const { data, error } = await client
                .from("order_status_history")
                .select("order_id, changed_at")
                .eq("tenant_id", tenantId)
                .eq("to_status", "in_transit")
                .in("order_id", part.map((o) => o.id));
            if (error) throw error;
            return (data ?? []) as TransitHistoryRow[];
        }),
    );
    return inTransitSince(orders, history.flat());
}
