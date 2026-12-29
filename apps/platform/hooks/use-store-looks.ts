"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";

const NONE: readonly string[] = [];

/** The looks the shop's store wears (template ids): the live one and the one being edited. Empty until read. */
export function useStoreLooks(enabled = true): readonly string[] {
    const { tenantId } = useAuth();
    const { data } = useQuery({
        queryKey: ["store-looks", tenantId],
        queryFn: async () => {
            if (!tenantId) return NONE;
            // The ids alone, never the multi-hundred-KB jsonb blobs.
            const { data: row, error } = await supabase
                .from("tenants")
                .select("id, live:store_config_v2->template->>direction_id, draft:store_config_v2_draft->template->>direction_id")
                .eq("id", tenantId)
                .single();
            if (error) throw error;
            return [...new Set([row.live, row.draft].filter((id): id is string => typeof id === "string" && id !== ""))];
        },
        enabled: enabled && Boolean(tenantId),
        staleTime: 5 * 60_000,
    });
    return data ?? NONE;
}
