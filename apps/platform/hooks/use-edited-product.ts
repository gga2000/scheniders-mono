"use client";

import { useMemo } from "react";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useProductDetails } from "@/hooks/use-products-query";
import type { Product } from "@/types/product";

type EditedProduct = { state: "ready"; product: Product } | { state: "loading" | "failed" | "missing"; product?: undefined };

/** The product a page edits, whole: `missing` once the shop is known not to have it, `failed` while that could not be read. */
export function useEditedProduct(productId: string): EditedProduct {
    const { products, loading, pending, error } = useProductsCrud({ withSales: true });
    const listRow = products.find((p) => p.id === productId);
    // The list leaves out the long fields; the editor starts only once they are here.
    const details = useProductDetails(listRow ? productId : null);
    const product = useMemo(() => (listRow && details.data ? { ...listRow, ...details.data } : undefined), [listRow, details.data]);
    const detailsFailed = !!listRow && details.isError;

    if (loading || (pending && !error) || (listRow && !product && !detailsFailed && details.data !== null)) return { state: "loading" };
    if (product) return { state: "ready", product };
    return { state: error || detailsFailed ? "failed" : "missing" };
}
