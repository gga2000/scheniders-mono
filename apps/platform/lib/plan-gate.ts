import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { PlanFeature } from "@scheniders/shared/plan-features";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/**
 * The server side of the plan switches. Jobs and routes that run a tool for
 * a shop ask here first, so a tool a shop may not use never runs, whatever
 * the screen showed. The database decides (public.tenant_has_feature): the
 * plan that opens the tool, as Ali set it on the admin app's plans page, or
 * a try staff opened for this shop.
 */

/** Of `tenantIds`, the shops that may run `feature`. Throws when the database can't answer. */
export async function shopsWithFeature(db: ServiceClient, tenantIds: readonly string[], feature: PlanFeature): Promise<Set<string>> {
    const ids = [...new Set(tenantIds)];
    if (ids.length === 0) return new Set();
    const { data, error } = await db.rpc("tenants_with_feature", { p_tenant_ids: ids, p_key: feature });
    if (error) throw new Error(`Could not read shop plans: ${error.message}`);
    return new Set(((data ?? []) as unknown[]).filter((id): id is string => typeof id === "string"));
}

export type ShopFeatureCheck = { ok: true; allowed: boolean } | { ok: false; error: string };

/** Whether one shop may run `feature`; a read error comes back instead of throwing. */
export async function shopHasFeature(db: ServiceClient, tenantId: string, feature: PlanFeature): Promise<ShopFeatureCheck> {
    const { data, error } = await db.rpc("tenant_has_feature", { p_tenant_id: tenantId, p_key: feature });
    if (error) return { ok: false, error: `Could not read the shop's plan: ${error.message}` };
    return { ok: true, allowed: data === true };
}

/** The body a route answers with when the shop's plan does not open the tool (HTTP 403). */
export function planLockedBody(feature: PlanFeature) {
    return { error: "plan_feature_locked", feature } as const;
}
