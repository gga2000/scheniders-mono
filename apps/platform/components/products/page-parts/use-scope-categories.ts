"use client";

import { useMemo } from "react";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useProductsQuery } from "@/hooks/use-products-query";
import type { ScopeCategory } from "./scope-picker";

/** The shop's categories, and how many products each holds, for «يطلع لـ». */
export function useScopeCategories() {
    const { data: categories } = useCategoriesQuery();
    const { data: products } = useProductsQuery();
    return useMemo(() => {
        const list: ScopeCategory[] = (categories ?? []).map((c) => ({ id: c.id, name: c.name }));
        const counts: Record<string, number> = {};
        for (const p of products ?? []) {
            if (p.category_id && !p.is_archived && !p.is_supply) counts[p.category_id] = (counts[p.category_id] ?? 0) + 1;
        }
        return { categories: list, counts };
    }, [categories, products]);
}
