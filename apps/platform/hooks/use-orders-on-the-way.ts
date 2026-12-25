"use client";

import { useQuery } from "@tanstack/react-query";
import { OPEN_PO_STATUSES } from "@/components/products/supplies/po-status-chip";
import { useAuth } from "@/hooks/use-auth";
import { groupOnTheWay, onTheWayRowsSchema } from "@/lib/products/on-the-way";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import { supabase } from "@/lib/supabase";

/**
 * Purchase orders that have not fully arrived (drafts too), with the pieces
 * each still brings. Under the open orders' key, so every purchase order
 * action refreshes it with the rest.
 */
export function useOrdersOnTheWay() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["open-pos-by-supply", tenantId, "orders"] as const,
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async () => {
            const rows = await fetchAllPages<unknown>((from, to) =>
                supabase
                    .from("purchase_order_items")
                    .select(
                        "id, product_id, variant_id, product_name, variant_name, quantity_ordered, quantity_received, products!inner(sell_unit, unit_step), purchase_orders!inner(id, po_number, status, supplier_name, expected_date)",
                    )
                    .eq("purchase_orders.tenant_id", tenantId ?? "")
                    .in("purchase_orders.status", ["draft", ...OPEN_PO_STATUSES])
                    .order("id")
                    .range(from, to),
            );
            return groupOnTheWay(onTheWayRowsSchema.parse(rows));
        },
    });
}
