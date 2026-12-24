"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { orderKeys } from "@/hooks/use-orders-query";
import { supabase } from "@/lib/supabase";

/** More than this are counted, not listed. */
const LISTED = 5;

const rowSchema = z.object({ id: z.string(), order_id: z.string(), customer_name: z.string().nullable(), city: z.string().nullable() });

export interface PrimeNoRecord {
    count: number;
    /** The longest-waiting ones. */
    orders: z.infer<typeof rowSchema>[];
}

/**
 * Orders on the road that have no Prime parcel behind them (shipped with the
 * Excel file, or before the shop was linked). No status read ever reaches
 * them, so a person has to close them. Orders with another courier are not
 * Prime's and are left out.
 */
export function usePrimeNoRecord() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: [...orderKeys.lists(), "prime-no-record", tenantId],
        enabled: !!session && clientReady && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<PrimeNoRecord> => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error, count } = await supabase
                .from("orders")
                .select("id, order_id, customer_name, city, prime_shipments(id)", { count: "exact" })
                .eq("tenant_id", tenantId)
                .eq("status", "in_transit")
                .is("deleted_at", null)
                .is("prime_shipments", null)
                .or("delivery_company.is.null,delivery_company.eq.prime")
                .is("courier_name", null)
                .not("is_test", "is", true)
                .order("created_at", { ascending: true })
                .limit(LISTED);
            if (error) throw error;
            return { count: count ?? 0, orders: z.array(rowSchema).parse(data) };
        },
    });
}
