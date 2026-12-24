import { shopIdentityFromRow } from "@scheniders/shared";
import { useTenantRow } from "@/hooks/use-tenant";
import type { TenantRow } from "@/lib/frame-reads";

export interface TenantBrand {
    name: string | null;
    logoUrl: string | null;
}

const EMPTY: TenantBrand = { name: null, logoUrl: null };

function brandOf(row: TenantRow | null): TenantBrand {
    if (!row) return EMPTY;
    const identity = shopIdentityFromRow(row);
    return { name: identity.name || null, logoUrl: identity.logoUrl };
}

/**
 * The store's name and logo, for branding the workspace channel, the till's
 * customer screen and WhatsApp bulk sends.
 *
 * The name and logo the live store shows (`store_config_v2.brand_kit.identity`),
 * else the account's (`business_name`, `branding.logo_url`): the one rule in
 * packages/shared shop-identity, read from the shared tenant row.
 */
export function useTenantBrand(): TenantBrand {
    return useTenantRow(brandOf).data ?? EMPTY;
}
