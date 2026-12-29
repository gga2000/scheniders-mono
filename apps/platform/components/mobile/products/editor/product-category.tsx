"use client";

import { Check, Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { normalizeArabic } from "@scheniders/shared";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { ReadFailed } from "@/components/ui/read-failed";
import { categoryTree } from "@/components/products/category-tree";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useCreateCategory } from "@/hooks/use-create-category";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface ProductCategorySheetProps {
    open: boolean;
    onClose: () => void;
    value: string | null;
    onChange: (id: string | null) => void;
}

/** The shop's categories, big enough for a thumb. A name that is not there yet is one tap away from being there. */
export function ProductCategorySheet(props: ProductCategorySheetProps) {
    const { t } = useLanguage();
    return (
        <PhoneSheet open={props.open} onClose={props.onClose} title={t("productEditor.category")} className="h-[80dvh]" bodyClassName="px-3" data-testid="phone-product-category">
            <CategoryList {...props} />
        </PhoneSheet>
    );
}

function CategoryList({ onClose, value, onChange }: ProductCategorySheetProps) {
    const { t } = useLanguage();
    const { data: categories = [], isLoading, isLoadingError, refetch } = useCategoriesQuery();
    const { create, creating } = useCreateCategory();
    const [query, setQuery] = useState("");
    const typed = query.trim();
    const word = normalizeArabic(typed.toLowerCase());
    const rows = categoryTree(categories).filter(({ category }) => normalizeArabic(category.name.toLowerCase()).includes(word));
    const known = categories.some((category) => category.name.trim().toLowerCase() === typed.toLowerCase());
    const pick = (id: string | null) => {
        onChange(id);
        onClose();
    };
    const row = (id: string | null, name: string, depth: number) => (
        <li key={id ?? "none"}>
            <button type="button" aria-pressed={value === id} onClick={() => pick(id)} style={{ paddingInlineStart: `${16 + (typed ? 0 : depth) * 20}px` }} className={cn("flex min-h-[54px] w-full items-center gap-3 rounded-[18px] pe-4 text-start text-[17px] font-bold", value === id ? "bg-foreground text-background" : "text-foreground active:bg-foreground/[0.06]")}>
                <span className="min-w-0 flex-1 truncate"><bdi>{name}</bdi></span>
                {value === id && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
            </button>
        </li>
    );

    return (
        <>
            <PhoneSearchField on="sheet" value={query} onChange={setQuery} placeholder={t("phone.product.categorySearch")} clearLabel={t("phone.products.clearSearch")} className="mb-2" />
            {isLoadingError ? <ReadFailed onRetry={() => void refetch()} /> : isLoading ? (
                <p role="status" className="grid min-h-32 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--foreground-muted)]" aria-label={t("common.loading")} /></p>
            ) : (
                <ul className="space-y-1">
                    {typed && !known && (
                        <li>
                            <button type="button" disabled={creating} onClick={() => void create(typed).then((id) => { if (id) pick(id); })} className="flex min-h-[54px] w-full items-center gap-3 rounded-[18px] bg-foreground/[0.06] px-4 text-start text-[17px] font-bold text-foreground active:bg-foreground/[0.1]">
                                {creating ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" /> : <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />}
                                <span className="min-w-0 truncate">{t("phone.product.categoryAdd", { name: typed })}</span>
                            </button>
                        </li>
                    )}
                    {!typed && row(null, t("products.category.uncategorized"), 0)}
                    {rows.map(({ category, depth }) => row(category.id, category.name, depth))}
                </ul>
            )}
        </>
    );
}
