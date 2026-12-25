"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";

/** Whether the shop has a published store (`published`), or at least one being made (`started`). */
export function useStorePresence(enabled = true) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["store-presence", tenantId],
        queryFn: async () => {
            if (!tenantId) return null;
            // Presence only: the schema_version scalars, never the multi-hundred-KB jsonb blobs.
            const { data, error } = await supabase
                .from("tenants")
                .select("id, v2:store_config_v2->schema_version, draft:store_config_v2_draft->schema_version")
                .eq("id", tenantId)
                .single();
            if (error) throw error;
            return { published: data.v2 != null, started: data.v2 != null || data.draft != null };
        },
        enabled: enabled && Boolean(tenantId),
        staleTime: 5 * 60_000,
    });
}
