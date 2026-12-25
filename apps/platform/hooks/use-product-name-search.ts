"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { productKeys } from "@/hooks/use-products-query";
import { loadFailureKind, type LoadFailureKind } from "@/lib/load-failure";
import { productRepository, type ProductSearchMatch } from "@/lib/repositories/product-repository";

const EMPTY: ProductSearchMatch[] = [];

/** Under `productKeys.all`, so a product mutation's invalidation refreshes these too. */
export const productNameSearchKeys = {
    term: (tenantId: string | null, text: string, limit: number) =>
        [...productKeys.all, "name-search", tenantId, text, limit] as const,
};

export interface ProductNameSearch {
    products: ProductSearchMatch[];
    /** A request for the current term is on its way and has not answered yet. */
    pending: boolean;
    /** Why there is no answer, so it is not read as "no such product" (see ServerOrderSearch.failure). */
    failure: LoadFailureKind | null;
    /** Runs the current search again (after a failure). */
    retry: () => void;
}

/**
 * Catalogue products whose name contains `term` (already debounced by the
 * caller), for the top-bar search. An empty term makes no request.
 */
export function useProductNameSearch(term: string, limit: number): ProductNameSearch {
    const { session, clientReady, tenantId } = useAuth();
    const text = term.trim();

    const query = useQuery({
        queryKey: productNameSearchKeys.term(tenantId, text, limit),
        queryFn: () => {
            if (!tenantId) throw new Error("No active tenant");
            return productRepository.searchByName(tenantId, text, limit);
        },
        enabled: text.length > 0 && !!session && clientReady && !!tenantId,
        staleTime: 60_000,
        placeholderData: keepPreviousData,
    });

    const online = useNetworkStatus();
    const active = text.length > 0;
    const unanswered = active && (query.isPending || query.isPlaceholderData);
    // Offline, a request is not sent and does not fail: it waits for the connection.
    const waitsForNetwork = unanswered && query.fetchStatus === "paused";
    return {
        products: active && !waitsForNetwork ? query.data ?? EMPTY : EMPTY,
        pending: unanswered && !waitsForNetwork,
        failure: !active ? null : query.error ? loadFailureKind(query.error, online) : waitsForNetwork ? "network" : null,
        retry: () => void query.refetch(),
    };
}
