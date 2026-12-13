import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { hasFeature, type PlanFeature } from "@scheniders/shared/plan-features";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/**
 * The server side of the plan switches (packages/shared/src/plan-features.ts).
 * Jobs and routes that run a tool for a shop ask here first, so a tool a
 * shop's plan does not open never runs, whatever the screen showed.
 */

/** Of `tenantIds`, the shops whose plan opens `feature`. Throws when the shops can't be read. */
export async function shopsWithFeature(db: ServiceClient, tenantIds: readonly string[], feature: PlanFeature): Promise<Set<string>> {
    const ids = [...new Set(tenantIds)];
    if (ids.length === 0) return new Set();
    const { data, error } = await db.from("tenants").select("id, plan, status, is_demo").in("id", ids);
    if (error) throw new Error(`Could not read shop plans: ${error.message}`);
    return new Set(
        (data ?? []).filter((shop) => hasFeature(shop, feature)).map((shop) => shop.id),
    );
}

export type ShopFeatureCheck = { ok: true; allowed: boolean } | { ok: false; error: string };

/** Whether one shop's plan opens `feature`; a read error comes back instead of throwing. */
export async function shopHasFeature(db: ServiceClient, tenantId: string, feature: PlanFeature): Promise<ShopFeatureCheck> {
    const { data, error } = await db.from("tenants").select("plan, status, is_demo").eq("id", tenantId).maybeSingle();
    if (error) return { ok: false, error: `Could not read the shop's plan: ${error.message}` };
    return { ok: true, allowed: !!data && hasFeature(data, feature) };
}

/** The body a route answers with when the shop's plan does not open the tool (HTTP 403). */
export function planLockedBody(feature: PlanFeature) {
    return { error: "plan_feature_locked", feature } as const;
}
