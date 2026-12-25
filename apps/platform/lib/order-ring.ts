import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { readPushPref } from "@/lib/frame-reads";

/** Whether a new order rings anywhere for this person: a browser signed up for pop-ups, or a phone with the Fermi app. */
export async function readRings(tenantId: string, userId: string): Promise<boolean> {
    const [browsers, phones] = await Promise.all([
        supabase.from("chat_push_subscriptions").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("user_id", userId),
        // Row security already keeps this to the person's own phones.
        supabase.from("app_devices").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("alerts_on", true),
    ]);
    if (browsers.error) throw browsers.error;
    if (phones.error) throw phones.error;
    return (browsers.count ?? 0) + (phones.count ?? 0) > 0;
}

/** A shopper's own order still waiting on Orders, not a test and not the guide's practice. */
export async function hasStoreOrder(client: SupabaseClient, tenantId: string): Promise<boolean> {
    const { data, error } = await client
        .from("orders")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("source", "storefront")
        .in("status", ["new", "contacted", "no_response", "confirmed"])
        .not("is_test", "is", true)
        .is("deleted_at", null)
        .limit(1);
    if (error) throw error;
    return data.length > 0;
}

/**
 * What the owner should hear about ringing:
 *   - fine: something rings, or they switched pop-ups off themselves;
 *   - silent: an order now would ring nowhere;
 *   - unheard: a shopper's order is already waiting, and nothing rang.
 */
export type RingState = "fine" | "silent" | "unheard";

export async function readRingState(tenantId: string, userId: string): Promise<RingState> {
    const [rings, wanted] = await Promise.all([readRings(tenantId, userId), readPushPref(supabase, userId, tenantId)]);
    if (rings || !wanted) return "fine";
    return (await hasStoreOrder(supabase, tenantId)) ? "unheard" : "silent";
}

export const ringStateKey = (tenantId: string | null, userId: string | undefined) => ["order-ring", tenantId, userId] as const;
export const storeOrderKey = (tenantId: string) => ["store-order-waiting", tenantId] as const;
