import type { Order } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import { readAfterSalePickups, type AfterSalePickup } from "@/lib/after-sale/pickups";

/** The pickup lines of the refund and replacement orders about to be printed (readAfterSalePickups), read as the signed-in person. */
export async function loadAfterSalePickups(orders: Order[]): Promise<Record<string, AfterSalePickup>> {
    const tenantId = orders.find((o) => o.tenant_id)?.tenant_id;
    return tenantId ? readAfterSalePickups(supabase, tenantId, orders) : {};
}
