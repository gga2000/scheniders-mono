"use client";

import { useQuery } from "@tanstack/react-query";
import type { GovernorateShippingConfig } from "@scheniders/shared";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";

/** The shop's published shipping config (tenants.store_config_v2.commerce.shipping), or null when it has none. */
export function useStoreShipping() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["tenant", tenantId, "shipping"],
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<GovernorateShippingConfig | null> => {
            const { data, error } = await supabase
                .from("tenants")
                .select("shipping:store_config_v2->commerce->shipping")
                .eq("id", tenantId!)
                .maybeSingle();
            if (error) throw error;
            const shipping = (data as { shipping: GovernorateShippingConfig | null } | null)?.shipping;
            return shipping && typeof shipping === "object" ? shipping : null;
        },
    });
}
