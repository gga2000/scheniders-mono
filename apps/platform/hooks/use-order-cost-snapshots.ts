"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { useAuth } from "@/components/auth/auth-provider";
import type { CostSnapshots } from "@/lib/finance/item-cost";

const RowsSchema = z.array(z.object({ order_id: z.string(), item_unit_costs: z.array(z.number().nullable()) }));

/**
 * What each delivered order's goods cost when it was delivered, line by line.
 *
 * The database freezes the unit costs at delivery (orders.item_unit_costs) and
 * hands them only to a member who may see product cost, through
 * finance_order_costs(). Until the query answers, or for a member who may not
 * see cost, the map is empty and every line is priced at the cost on file now,
 * which is what the Finances page did before snapshots existed.
 */
export function useOrderCostSnapshots(enabled = true): CostSnapshots {
    const { tenantId } = useAuth();

    const { data } = useQuery({
        queryKey: ["finance-order-costs", tenantId],
        enabled: enabled && Boolean(tenantId),
        staleTime: 5 * 60 * 1000,
        queryFn: async () => {
            // Paged: the API answers 1,000 rows at most, and an order past them would be priced at today's cost.
            const rows = await fetchAllPages((from, to) =>
                supabase.rpc("finance_order_costs", { p_tenant_id: tenantId ?? "" }).order("order_id").range(from, to),
            );
            return RowsSchema.parse(rows).map((r): [string, (number | null)[]] => [r.order_id, r.item_unit_costs]);
        },
    });

    return useMemo(() => new Map(data ?? []), [data]);
}
