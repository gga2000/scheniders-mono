"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";

const pieceSchema = z.object({
    items: z.array(z.object({ name: z.string(), image_url: z.string().nullish() })).nullable(),
});

/** The first product of one order, with its photo: what the wall says somebody just bought. */
export function useOrderPiece(orderId: string | undefined) {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: ["order-piece", tenantId, orderId],
        enabled: !!orderId && !!session && clientReady && !!tenantId,
        staleTime: Infinity,
        queryFn: async () => {
            if (!tenantId || !orderId) throw new Error("order piece requested without a shop or an order");
            const { data, error } = await supabase.from("orders").select("items").eq("tenant_id", tenantId).eq("id", orderId).maybeSingle();
            if (error) throw error;
            return data ? pieceSchema.parse(data).items?.[0] ?? null : null;
        },
    });
}
