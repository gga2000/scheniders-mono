"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePermission } from "@/hooks/use-permission";
import { refreshProductRows } from "@/hooks/use-products-query";
import { PERMISSIONS } from "@/lib/permissions";
import { riseRows, type PriceRaise, type RiseRow } from "@/lib/products/cost-rise";
import { productRepository } from "@/lib/repositories/product-repository";
import type { Product } from "@/lib/supabase";

const costRisesKey = (tenantId: string | null | undefined) => ["cost-rises", tenantId] as const;

/** After any change of a price or a cost: the rises left to decide on, and the products' reports. */
export const refreshPriceStories = (client: QueryClient, tenantId: string | null) =>
    Promise.all([client.invalidateQueries({ queryKey: costRisesKey(tenantId) }), client.invalidateQueries({ queryKey: ["product-report", tenantId] })]);

/** Products whose cost went up while the price stayed. Only for whoever may set the price. */
export function useCostRises(products: readonly Product[]): RiseRow[] {
    const { tenantId } = useAuth();
    const canManage = usePermission().can(PERMISSIONS.MANAGE_PRODUCTS);
    const { data } = useQuery({
        queryKey: costRisesKey(tenantId),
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
        onSettled: (_data, _err, raises) => Promise.all([refreshProductRows(client, tenantId, raises.map((r) => r.id)), refreshPriceStories(client, tenantId)]),
    });
}

/** Undo of a raise: every product gets back the prices it had. */
export function useUndoRaise() {
    const client = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (previous: Parameters<typeof productRepository.restorePrices>[0]) => productRepository.restorePrices(previous),
        onSettled: (_data, _err, previous) => Promise.all([refreshProductRows(client, tenantId, previous.map((p) => p.id)), refreshPriceStories(client, tenantId)]),
    });
}

export function useKeepPrices() {
    const client = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (ids: string[]) => productRepository.keepPricesAfterCostRise(tenantId ?? "", ids),
        onSettled: () => client.invalidateQueries({ queryKey: costRisesKey(tenantId) }),
    });
}
