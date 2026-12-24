"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";

const schema = z.object({ discounts: z.array(z.object({ code: z.string(), enabled: z.boolean().optional() })).nullable() }).nullable();
export type StoreEditorCode = { code: string; enabled?: boolean };

/** The coupon codes of the published store (commerce.discounts), read only. */
export function useStoreEditorCodes() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["offer-codes", tenantId, "store-editor"] as const,
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<StoreEditorCode[]> => {
            const { data, error } = await supabase.from("tenants").select("discounts:store_config_v2->commerce->discounts").eq("id", tenantId!).maybeSingle();
            if (error) throw error;
            return schema.parse(data)?.discounts ?? [];
        },
    });
}
