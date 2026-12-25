import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/** `{ "2026-11-29": 12, ... }`: days with no orders are left out. */
const ordersPerDaySchema = z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().int().nonnegative());

export type OrdersPerDay = z.infer<typeof ordersPerDaySchema>;

export const ordersPerDayKey = (tenantId: string | null, from: string, to: string) => ["orders-per-day", tenantId, from, to] as const;

/**
 * Orders placed on each Baghdad day of [from, to], read as the client's user:
 * by hooks/use-orders-per-day.ts in the browser and by the first load of a
 * phone's Home (lib/boot/read.ts). get_orders_per_day counts them the way the
 * analytics bar's «الطلبات» does, so the two never disagree.
 */
export async function readOrdersPerDay(client: SupabaseClient, tenantId: string, from: string, to: string): Promise<OrdersPerDay> {
    const { data, error } = await client.rpc("get_orders_per_day", { _tenant_id: tenantId, _from: from, _to: to });
    if (error) throw error;
    return ordersPerDaySchema.parse(data ?? {});
}
