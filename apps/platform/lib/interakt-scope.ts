import { sharedSenderAllows } from "@/lib/interakt";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/**
 * Whose orders an Interakt delivery may be about.
 *
 * `shared`: it came from the platform's one WhatsApp number, which every shop
 * on INTERAKT_SENDER_TENANT_IDS sends from, so it can be about any of them and
 * the order names the shop. `homeTenantId` is the shop whose address the number
 * posts to (Interakt keeps one address per number).
 * `shop`: anything else, that one shop and nothing beyond it.
 */
export type InteraktScope =
    | { kind: "shared"; homeTenantId: string | null }
    | { kind: "shop"; tenantId: string };

/** Whether an order of this shop may be touched by a delivery with this scope. */
export function scopeAllows(scope: InteraktScope, tenantId: string | null | undefined): tenantId is string {
    if (!tenantId) return false;
    return scope.kind === "shop" ? scope.tenantId === tenantId : sharedSenderAllows(tenantId);
}

/**
 * The scope of a delivery posted to one shop's address. The shared number is
 * the platform's, and its address is on the platform's own shop (plan
 * `internal`, which no merchant can give their shop). A merchant's shop keeps
 * its own secret, so its deliveries, signed or not, stay inside that shop.
 */
export async function scopeOfShopAddress(db: ServiceDb, tenantId: string, signed: boolean): Promise<InteraktScope> {
    const shop: InteraktScope = { kind: "shop", tenantId };
    if (!signed || !sharedSenderAllows(tenantId)) return shop;
    const { data, error } = await db.from("tenants").select("plan").eq("id", tenantId).maybeSingle();
    if (error) throw new Error(`Could not read the shop of this WhatsApp address: ${error.message}`);
    return data?.plan === "internal" ? { kind: "shared", homeTenantId: tenantId } : shop;
}
