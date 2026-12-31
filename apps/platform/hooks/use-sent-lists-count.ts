"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useSellsWholesale } from "@/hooks/use-tenant";
import { supabase } from "@/lib/supabase";

/** How many lists from the shops' own pages wait for an answer. Under the wholesale key, so every wholesale write reads it again. */
export function useSentListsCount(): number {
    const { session, clientReady, tenantId } = useAuth();
    const wholesale = useSellsWholesale();
    const { data } = useQuery({
        queryKey: ["wholesale", tenantId, "sent"],
        enabled: wholesale && !!session && clientReady && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<number> => {
            if (!tenantId) return 0;
            const { data: waiting, error } = await supabase.rpc("wholesale_asks_waiting", { p_tenant_id: tenantId });
            if (error) throw error;
            return waiting;
        },
    });
    return data ?? 0;
}
