"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { CACHE_PRESETS } from "@/lib/query-config";
import { supabase } from "@/lib/supabase";

const storyProductSchema = z.object({ name: z.string(), price: z.number(), image_url: z.string() });

/** The product a story picture shows: the best seller a shopper can buy that has a photo, else the newest one. */
export function useStoryProduct(tenantId: string | null) {
    return useQuery({
        queryKey: ["story-product", tenantId],
        queryFn: async () => {
            if (!tenantId) throw new Error("a story's product was asked for without a shop");
            const { data, error } = await supabase
                .from("products")
                .select("name, price, image_url")
                .eq("tenant_id", tenantId)
                .eq("status", "active")
                .eq("is_visible", true)
                .eq("is_supply", false)
                .gt("price", 0)
                .not("image_url", "is", null)
                .neq("image_url", "")
                .order("bestseller_rank", { ascending: true, nullsFirst: false })
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            return data ? storyProductSchema.parse(data) : null;
        },
        enabled: !!tenantId,
        staleTime: CACHE_PRESETS.STANDARD.staleTime,
    });
}
