"use client";

import { useQuery } from "@tanstack/react-query";
import { SHOP_IDENTITY_COLUMNS, shopIdentityFromRow, type ShopIdentityRow } from "@scheniders/shared";
import { supabase } from "@/lib/supabase";

/**
 * The name of the store a signed-in person works in, for "signed in to …"
 * lines on the auth pages: the name its live store shows, else its sign-up
 * name (packages/shared shop-identity).
 */
export function useStoreName(tenantId: string | null) {
    return useQuery<string | null>({
        queryKey: ["auth-store-name", tenantId],
        enabled: tenantId !== null,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (tenantId === null) return null;
            const { data, error } = await supabase.from("tenants").select(SHOP_IDENTITY_COLUMNS).eq("id", tenantId).maybeSingle();
            if (error) throw error;
            if (!data) return null;
            return shopIdentityFromRow(data as ShopIdentityRow).name || null;
        },
    });
}
