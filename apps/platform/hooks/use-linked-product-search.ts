"use client";

import { useState } from "react";
import type { FilterValues } from "@/components/products/advanced-filters";
import { parseFilterParam } from "@/lib/product-filter-param";

/**
 * `/products?search=<name>`: the link the top search opens the products list
 * with, on one product. The page used to ignore it and showed the whole list.
 *
 * It is applied when the link arrives, also while the page is already open, and
 * the page then drops it from the address, so that following the same link
 * again (after the box was cleared) applies it again. Only the filters the link
 * itself carries stay on (an archived product comes with "show archived"): one
 * left on from earlier could hide the very product that was asked for.
 */
export function useLinkedProductSearch(
    params: Pick<URLSearchParams, "get"> | null,
    apply: (search: string, filters: FilterValues | null) => void,
): void {
    const linked = params?.get("search") || null;
    const [applied, setApplied] = useState<string | null>(null);
    if (linked !== applied) {
        setApplied(linked);
        if (linked !== null) {
            const filters = params?.get("filters");
            apply(linked, filters ? parseFilterParam(filters) : null);
        }
    }
}
