"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePermission } from "@/hooks/use-permission";
import { priceStoryKeys, refreshAfterPriceChange } from "@/hooks/use-products-query";
import { PERMISSIONS } from "@/lib/permissions";
import { riseRows, type PriceRaise, type RiseRow } from "@/lib/products/cost-rise";
import { productRepository } from "@/lib/repositories/product-repository";
import type { Product } from "@/lib/supabase";

/** Products whose cost went up while the price stayed. Only for whoever may set the price. */
export function useCostRises(products: readonly Product[]): RiseRow[] {
    const { tenantId } = useAuth();
    const canManage = usePermission().can(PERMISSIONS.MANAGE_PRODUCTS);
    const { data } = useQuery({
        queryKey: priceStoryKeys.rises(tenantId),
        enabled: canManage && !!tenantId,
        // A cost saved a moment ago on the product's page must show on the way back.
        staleTime: 0,
        queryFn: () => productRepository.getCostRises(tenantId ?? ""),
    });
    return useMemo(() => (canManage && data ? riseRows(data, products) : []), [canManage, data, products]);
}

export function useRaisePrices() {
    const client = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (raises: readonly PriceRaise[]) => productRepository.raisePrices(raises),
        onSettled: (_data, _err, raises) => refreshAfterPriceChange(client, tenantId, raises.map((r) => r.id)),
    });
}

export function useKeepPrices() {
    const client = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (ids: string[]) => productRepository.keepPricesAfterCostRise(tenantId ?? "", ids),
        onSettled: () => client.invalidateQueries({ queryKey: priceStoryKeys.rises(tenantId) }),
    });
}
