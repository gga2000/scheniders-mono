"use client";

import { useMemo, useState } from "react";
import { priceListEntry, type LiveOffers, type LocaleCode, type PriceListEntry, type PriceListItem } from "@scheniders/shared";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { canBeListed, listProduct } from "@/lib/price-list";
import type { Product } from "@/lib/supabase";

export interface ListedProduct {
    product: Product;
    category: string | null;
    /** As the store sells it today, in the app's language: the rows read this. */
    retail: PriceListEntry;
    /** Its line on the list, in the store's language. */
    entry: (item: PriceListItem) => PriceListEntry;
}

/** The products a list may hold, priced as the store prices them today. */
export function useListedProducts(products: readonly Product[], live: LiveOffers | null, storeLocale: LocaleCode, appLocale: LocaleCode): ReadonlyMap<string, ListedProduct> {
    const categories = useCategoriesQuery().data;
    const [now] = useState(() => new Date());
    return useMemo(() => {
        const names = new Map((categories ?? []).map((category) => [category.id, category.name]));
        return new Map(
            products.filter(canBeListed).map((product) => {
                const category = product.category_id ? (names.get(product.category_id) ?? null) : null;
                const listed = listProduct(product, category, live, now);
                return [
                    product.id,
                    {
                        product,
                        category,
                        retail: priceListEntry(listed, { product_id: product.id, price_iqd: null, min_pieces: null }, appLocale),
                        entry: (item: PriceListItem) => priceListEntry(listed, item, storeLocale),
                    },
                ];
            }),
        );
    }, [products, categories, live, now, storeLocale, appLocale]);
}
