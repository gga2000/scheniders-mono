import { useQuery } from "@tanstack/react-query";
import { SHOP_IDENTITY_COLUMNS, shopIdentityFromRow, type ShopIdentityRow } from "@scheniders/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";

export interface TenantBrand {
    name: string | null;
    logoUrl: string | null;
}

const EMPTY: TenantBrand = { name: null, logoUrl: null };

/**
 * The store's name and logo, for branding the workspace channel, the till's
 * customer screen and WhatsApp bulk sends.
 *
 * The name and logo the live store shows (`store_config_v2.brand_kit.identity`),
 * else the account's (`business_name`, `branding.logo_url`): the one rule in
 * packages/shared shop-identity, read as JSON paths so the whole store config
 * (tens of KB on a built-out store) never crosses the wire for two strings.
 *
 * Tenant scoping is the `tenants` RLS SELECT policy; the query keys on tenantId
 * so the cache stays per-tenant.
 */
export function useTenantBrand(): TenantBrand {
    const { user, tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["chat", "tenant-brand", tenantId],
        enabled: !!user?.id && !!tenantId,
        // Branding changes about once a quarter; don't re-fetch it on every open.
        staleTime: 10 * 60_000,
        queryFn: async (): Promise<TenantBrand> => {
            const { data, error } = await supabase
                .from("tenants")
                .select(SHOP_IDENTITY_COLUMNS)
                .eq("id", tenantId!)
                .maybeSingle();
            if (error) throw error;
            if (!data) return EMPTY;

            const identity = shopIdentityFromRow(data as ShopIdentityRow);
            return { name: identity.name || null, logoUrl: identity.logoUrl };
        },
    });
    return data ?? EMPTY;
}
