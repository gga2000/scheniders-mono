"use client";

import { ChevronDown } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useProductStore, type SortField } from "@/store/use-product-store";

const OPTIONS: { value: SortField; label: string }[] = [
    { value: "sales", label: "products.bestSelling" },
    { value: "revenue", label: "products.highestRevenue" },
    { value: "price", label: "products.highestPrice" },
    { value: "margin", label: "products.highestMargin" },
    { value: "stock", label: "products.highestStock" },
    { value: "lowStock", label: "products.lowestStock" },
    { value: "newest", label: "products.newestFirst" },
    { value: "name", label: "products.sortByName" },
    { value: "displayOrder", label: "products.customOrder" },
];

/** The products toolbar's order menu. It names a turned-around order too, so it never says the opposite of the list. */
export function ProductSortSelect({ canSeeCost }: { canSeeCost: boolean }) {
    const { t } = useLanguage();
    const sortBy = useProductStore((s) => s.sortBy);
    const sortReversed = useProductStore((s) => s.sortReversed);
    const setSortBy = useProductStore((s) => s.setSortBy);
    const options = OPTIONS.filter(({ value }) => value !== "margin" || canSeeCost);

    return (
        <div className="relative">
            <select
                aria-label={t("products.variants.sortBy")}
                value={options.some(({ value }) => value === sortBy) ? sortBy : "sales"}
                onChange={(e) => {
                    const next = options.find(({ value }) => value === e.target.value);
                    if (next) setSortBy(next.value);
                }}
                className="block h-10 cursor-pointer appearance-none rounded-xl border border-[var(--card-border)] bg-[var(--background)] pl-4 pr-10 text-sm text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
            >
                {options.map(({ value, label }) => (
                    <option key={value} value={value}>
                        {sortReversed && value === sortBy ? t("products.sortReversed", { name: t(label) }) : t(label)}
                    </option>
                ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        </div>
    );
}
