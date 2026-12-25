"use client";

import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type Product, type ProductVariant } from "@/lib/supabase";
import { productRepository, type ProductDetails, type ProductUpdate, type VariantUpdate } from "@/lib/repositories/product-repository";
import { CACHE_PRESETS } from '@/lib/query-config';
import { useAuth } from "@/components/auth/auth-provider";
import { diag } from "@/lib/diag";
import { categoryKeys } from "@/hooks/use-categories-query";
import { countKey, type CountTarget, type StockPile } from "@/lib/products/stock-count";
import { isProductCapError, productCapKey } from "@/hooks/use-product-cap";
import { useUpgradeStore } from "@/store/use-upgrade-store";

// Query keys
export type BulkPriceChange = Parameters<typeof productRepository.bulkChangePrice>[0][number];

export const productKeys = {
    all: ["products"] as const,
    lists: () => [...productKeys.all, "list"] as const,
    /** One tenant's list; a member of two stores never sees the other's cache. */
    list: (tenantId: string | null) => [...productKeys.lists(), tenantId] as const,
    details: () => [...productKeys.all, "detail"] as const,
    detail: (id: string) => [...productKeys.details(), id] as const,
    variants: (productId: string) => [...productKeys.detail(productId), "variants"] as const,
};


/**
 * After an edit to one product, re-read that row into the cached list instead
 * of re-downloading the catalogue (a 1,500-product store is several pages plus
 * the cost read). If the row cannot be read, fall back to the full refetch.
 */
export async function refreshProductRows(
    queryClient: QueryClient,
    tenantId: string | null,
    ids: string[],
): Promise<void> {
    if (!tenantId) return;
    // The Stock tab's numbers (what sells, what sleeps, where pieces went) come from the same stock; nothing waits for them.
    void queryClient.invalidateQueries({ queryKey: ["stock-pulse", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["stock-exits", tenantId] });
    const key = productKeys.list(tenantId);
    const unique = [...new Set(ids)];
    if (!queryClient.getQueryData(key) || unique.length === 0 || unique.length > ROW_REFRESH_LIMIT) {
        await queryClient.invalidateQueries({ queryKey: productKeys.lists() });
        return;
    }
    let rows: Product[];
    try {
        rows = await productRepository.findManyForList(tenantId, unique);
    } catch {
        await queryClient.invalidateQueries({ queryKey: productKeys.lists() });
        return;
    }
    const found = new Map(rows.map((row) => [row.id, row]));
    const byId = new Map(unique.map((id) => [id, found.get(id) ?? null]));
    queryClient.setQueryData<Product[]>(key, (old) => {
        if (!old) return old;
        const present = new Set(old.map((p) => p.id));
        // A new product is not in the list yet: it goes first (the list is newest first).
        const added = unique.flatMap((id) => {
            const row = byId.get(id);
            return row && !present.has(id) ? [row] : [];
        });
        return [
            ...added,
            ...old.filter((p) => !byId.has(p.id) || byId.get(p.id) !== null).map((p) => byId.get(p.id) ?? p),
        ];
    });
}

/** More rows than this and one full read is cheaper than many single ones. */
const ROW_REFRESH_LIMIT = 10;

/** What the app reads from prices and costs over time: the rises left to decide on, and the products' reports. */
export const priceStoryKeys = {
    rises: (tenantId: string | null) => ["cost-rises", tenantId] as const,
    reports: (tenantId: string | null) => ["product-report", tenantId] as const,
};

/** After a price or a cost was saved: the products' rows, and everything read from those numbers. */
export const refreshAfterPriceChange = (queryClient: QueryClient, tenantId: string | null, ids: string[]) =>
    Promise.all([
        refreshProductRows(queryClient, tenantId, ids),
        queryClient.invalidateQueries({ queryKey: priceStoryKeys.rises(tenantId) }),
        queryClient.invalidateQueries({ queryKey: priceStoryKeys.reports(tenantId) }),
    ]);

/**
 * The shop's products. `select` hands a caller only the part it needs (keep
 * the function's identity stable, it runs again when it changes).
 */
export function useProductsQuery<T = Product[]>({ enabled = true, select }: { enabled?: boolean; select?: (products: Product[]) => T } = {}) {
    const { session, clientReady, tenantId } = useAuth();
    const [fetchStartTime] = useState(() => performance.now());

    return useQuery({
        queryKey: productKeys.list(tenantId),
        queryFn: async () => {
            const hasSession = !!session;
            const elapsed = performance.now() - fetchStartTime;
            diag.log(`[Diag:Products] FETCH_START hasSession=${hasSession} clientReady=${clientReady} elapsedSinceMount=${elapsed.toFixed(1)}ms`);

            if (!tenantId) return [];
            const result = await productRepository.findAll(tenantId);

            const fetchMs = performance.now() - fetchStartTime;
            diag.log(`[Diag:Products] FETCH_DONE count=${result.length} fetchMs=${fetchMs.toFixed(1)}ms hasSession=${!!session}`);

            return result;
        },
        // CRITICAL: Wait for Supabase client's internal session to be ready
        // Not just React state - the client must have completed _initialize()
        enabled: enabled && !!session && clientReady && !!tenantId,
        select,
        staleTime: CACHE_PRESETS.STANDARD.staleTime * 2, // 10 mins
        gcTime: CACHE_PRESETS.STANDARD.gcTime * 2, // 30 mins
        refetchOnWindowFocus: true,
        // Network Optimization: Exponential backoff for 3G drops
        retry: 3,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    });
}

/**
 * One product's detail fields (description, dimensions, note cards), which the
 * list leaves out. Read fresh each time a page opens it, so an editor never
 * starts from text saved over since. `undefined` while loading; null when the
 * product is gone.
 */
export function useProductDetails(productId: string | null | undefined) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: [...productKeys.detail(productId ?? ""), "fields", tenantId],
        queryFn: async (): Promise<ProductDetails | null> => {
            if (!tenantId || !productId) return null;
            const found = await productRepository.findDetails(tenantId, [productId]);
            return found.get(productId) ?? null;
        },
        enabled: !!tenantId && !!productId,
        staleTime: 0,
        gcTime: 0,
        refetchOnWindowFocus: false,
    });
}

/**
 * Prefetch products for instant navigation
 */
export function usePrefetchProducts() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return () => {
        if (!tenantId) return;
        queryClient.prefetchQuery({
            queryKey: productKeys.list(tenantId),
            queryFn: () => productRepository.findAll(tenantId),
            staleTime: CACHE_PRESETS.STANDARD.staleTime,
        });
    };
}

// =============================================
// MUTATIONS
// =============================================

/** Start's product cap counts live products: an add, archive, restore or delete moves it. */
function refreshProductCap(queryClient: QueryClient, tenantId: string | null) {
    return queryClient.invalidateQueries({ queryKey: productCapKey(tenantId) });
}

export function useAddProductMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ data }: { data: Parameters<typeof productRepository.create>[0]; refresh?: boolean }) => {
            return productRepository.create(data, tenantId);
        },
        // Start's 50-product cap: the limit card says what stays and the way on.
        onError: (error) => {
            if (isProductCapError(error)) useUpgradeStore.getState().show("products.unlimited");
        },
        onSuccess: (created, { refresh }) =>
            Promise.all([
                refreshProductCap(queryClient, tenantId),
                refresh === false ? undefined : refreshProductRows(queryClient, tenantId, [created.id]),
            ]),
    });
}

export function useUpdateProductMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ id, data, expectedUpdatedAt }: { id: string; data: ProductUpdate; expectedUpdatedAt?: string; refresh?: boolean }) => {
            const updatedAt = await productRepository.update(id, data, { expectedUpdatedAt });
            return { id, data, updatedAt };
        },
        onMutate: async ({ id, data }) => {
            // Optimistic Update
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.map((p) => (p.id === id ? { ...p, ...data } : p))
            );
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) {
                queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
            }
        },
        // refresh: false when the caller (the editor's save) re-reads the row once itself.
        onSettled: async (_data, _err, { id, data, refresh }) => {
            if (refresh === false) return;
            await ("price" in data || "cost" in data ? refreshAfterPriceChange : refreshProductRows)(queryClient, tenantId, [id]);
        },
    });
}

export function useArchiveProductMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (id: string) => {
            await productRepository.archive(id);
            return id;
        },
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            // Assuming list filters out archived, we remove it
            // Or if list shows all, we update is_archived
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.map((p) => (p.id === id ? { ...p, is_archived: true } : p))
            );
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
        },
        onSettled: (_data, _err, id) =>
            Promise.all([refreshProductCap(queryClient, tenantId), refreshProductRows(queryClient, tenantId, [id])]),
    });
}

export function useRestoreProductMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (id: string) => {
            await productRepository.restore(id);
            return id;
        },
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.map((p) => (p.id === id ? { ...p, is_archived: false } : p))
            );
            return { previousProducts };
        },
        onError: (err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
            if (isProductCapError(err)) useUpgradeStore.getState().show("products.unlimited");
        },
        onSettled: (_data, _err, id) =>
            Promise.all([refreshProductCap(queryClient, tenantId), refreshProductRows(queryClient, tenantId, [id])]),
    });
}

/**
 * After a delete the cached list already lacks the rows (removed optimistically),
 * so only a failure re-reads them; curated collections (product_categories)
 * lose the product either way, so categories are refreshed.
 */
function afterDelete(queryClient: QueryClient, tenantId: string | null, ids: string[], failed: boolean) {
    return Promise.all([
        failed ? refreshProductRows(queryClient, tenantId, ids) : undefined,
        queryClient.invalidateQueries({ queryKey: categoryKeys.all }),
        refreshProductCap(queryClient, tenantId),
    ]);
}

export function useDeleteProductMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (id: string) => {
            await productRepository.delete(id);
            return id;
        },
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.filter((p) => p.id !== id)
            );
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
        },
        onSettled: (_data, err, id) => afterDelete(queryClient, tenantId, [id], err != null)
    });
}

export function useBulkUpdatePricesMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ changes, price }: { changes: BulkPriceChange[]; price: number }) => {
            await productRepository.bulkChangePrice(changes, price);
            return { ids: changes.map((c) => c.id), price };
        },
        onSettled: (_data, _err, { changes }) => refreshAfterPriceChange(queryClient, tenantId, changes.map((c) => c.id)),
    });
}

/** One product's price, from the quick box in the lists. */
export function useChangePriceMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (change: Parameters<typeof productRepository.changePrice>[0]) => productRepository.changePrice(change),
        onSettled: (_data, _err, { id }) => refreshAfterPriceChange(queryClient, tenantId, [id]),
    });
}

/** Undo of a price change: every product gets back the prices it had. */
export function useRestorePricesMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: (previous: Parameters<typeof productRepository.restorePrices>[0]) =>
            productRepository.restorePrices(previous),
        onSettled: (_data, _err, previous) => refreshAfterPriceChange(queryClient, tenantId, previous.map((p) => p.id)),
    });
}

export function useBulkArchiveMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            await productRepository.bulkArchive(ids);
            return ids;
        },
        onSettled: (_data, _err, ids) =>
            Promise.all([refreshProductCap(queryClient, tenantId), refreshProductRows(queryClient, tenantId, ids)]),
    });
}

export function useBulkRestoreMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            await productRepository.bulkRestore(ids);
            return ids;
        },
        onError: (error) => {
            if (isProductCapError(error)) useUpgradeStore.getState().show("products.unlimited");
        },
        onSettled: (_data, _err, ids) =>
            Promise.all([refreshProductCap(queryClient, tenantId), refreshProductRows(queryClient, tenantId, ids)]),
    });
}

export function useBulkDeleteMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (ids: string[]) => {
            await productRepository.bulkDelete(ids);
            return ids;
        },
        // bulk_delete_products is one statement: on success every id is gone.
        onSuccess: (_data, ids) => {
            const gone = new Set(ids);
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) => old?.filter((p) => !gone.has(p.id)));
        },
        onSettled: (_data, err, ids) => afterDelete(queryClient, tenantId, ids, err != null)
    });
}

export function useRecomputeInventoryMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async () => {
            await productRepository.recomputeInventory(tenantId);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: productKeys.lists() });
        },
    });
}

interface AdjustStockArgs {
    productId: string;
    /** The size to change, for a product sold in sizes. */
    variantId?: string | null;
    /** Units to add (positive) or remove (negative). */
    delta: number;
    reason: string;
    notes?: string;
}

/** Add or remove units; applied by the database to the current stock. */
export function useAdjustStockMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: ({ productId, variantId, delta, reason, notes }: AdjustStockArgs) =>
            productRepository.adjustStock({ productId, variantId, delta, reason, notes }),
        onMutate: async ({ productId, variantId, delta }) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            // A size's units are not on the product row; the refresh after the write brings them.
            if (!variantId) {
                queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                    old?.map((p) => (p.id === productId ? { ...p, stock_quantity: (p.stock_quantity ?? 0) + delta } : p))
                );
            }
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
        },
        onSettled: (_data, _err, { productId }) => refreshProductRows(queryClient, tenantId, [productId])
    });
}

interface CountStockArgs extends CountTarget {
    /** Which pile was counted: new units or open box. */
    pile: StockPile;
    counted: number;
    notes?: string;
}

export interface CountStockResult {
    saved: number;
    /** The counts that did not save, by countKey, and the first error. */
    failed: Map<string, unknown>;
}

/**
 * Set stock to shelf counts, one pile at a time; the database logs each
 * difference. A count with a variantId sets that size, never its product's
 * own row. A failure doesn't stop the rest. The counted products are
 * re-read once at the end, not after every row.
 */
export function useSetCountedStockMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (counts: CountStockArgs[]): Promise<CountStockResult> => {
            const result: CountStockResult = { saved: 0, failed: new Map() };
            for (const args of counts) {
                try {
                    if (args.pile === "open_box") await productRepository.setCountedOpenBox(args);
                    else await productRepository.setCountedStock(args);
                    result.saved++;
                } catch (err) {
                    result.failed.set(countKey(args, args.pile), err);
                }
            }
            return result;
        },
        onSettled: (_data, _err, counts) => refreshProductRows(queryClient, tenantId, counts.map((c) => c.productId))
    });
}

export function useBulkUpdateVisibilityMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ ids, isVisible }: { ids: string[]; isVisible: boolean }) => {
            await productRepository.bulkUpdateVisibility(ids, isVisible);
            return { ids, isVisible };
        },
        onMutate: async ({ ids, isVisible }) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.map((p) => (ids.includes(p.id) ? { ...p, is_visible: isVisible } : p))
            );
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
        },
        onSettled: (_data, _err, { ids }) => refreshProductRows(queryClient, tenantId, ids)
    });
}

export function useBulkUpdateDisplayOrderMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async (updates: { id: string; display_order: number }[]) => {
            await productRepository.bulkUpdateDisplayOrder(updates);
            return updates;
        },
        onMutate: async (updates) => {
            await queryClient.cancelQueries({ queryKey: productKeys.lists() });
            const previousProducts = queryClient.getQueryData<Product[]>(productKeys.list(tenantId));
            const updateMap = new Map(updates.map((u) => [u.id, u.display_order]));
            queryClient.setQueryData<Product[]>(productKeys.list(tenantId), (old) =>
                old?.map((p) => {
                    const newOrder = updateMap.get(p.id);
                    return newOrder !== undefined ? { ...p, display_order: newOrder } : p;
                })
            );
            return { previousProducts };
        },
        onError: (_err, _vars, context) => {
            if (context?.previousProducts) queryClient.setQueryData(productKeys.list(tenantId), context.previousProducts);
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    });
}

// Variant Mutations
export function useAddVariantMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ productId, data }: { productId: string; data: Partial<ProductVariant>; refresh?: boolean }) => {
            return productRepository.addVariant(productId, data, tenantId);
        },
        // refresh: false when the caller saves several variants and refreshes the row once at the end.
        onSettled: (_data, _err, { productId, refresh }) => (refresh === false ? undefined : refreshProductRows(queryClient, tenantId, [productId]))
    });
}

export function useUpdateVariantMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ id, data }: { productId: string; id: string; data: VariantUpdate; refresh?: boolean }) => {
            await productRepository.updateVariant(id, data);
            return { id, data };
        },
        // Only the product that owns the variant is re-read, not the whole catalogue.
        onSettled: (_data, _err, { productId, refresh }) => (refresh === false ? undefined : refreshProductRows(queryClient, tenantId, [productId]))
    });
}

export function useDeleteVariantMutation() {
    const queryClient = useQueryClient();
    const { tenantId } = useAuth();
    return useMutation({
        mutationFn: async ({ id }: { productId: string; id: string; refresh?: boolean }) => {
            await productRepository.deleteVariant(id);
            return id;
        },
        onSettled: (_data, _err, { productId, refresh }) => (refresh === false ? undefined : refreshProductRows(queryClient, tenantId, [productId]))
    });
}

