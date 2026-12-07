"use client";

import { useMemo, useState } from "react";
import { FolderOpen, Search, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import { storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { FIELD, ProductThumb } from "./offers-ui";

const MAX_ROWS = 40;

interface Props {
    products: readonly OfferProduct[];
    /** Offered only where a whole category can trigger the offer. */
    categories?: ReadonlyArray<{ id: string; name: string }>;
    excludeIds?: ReadonlySet<string>;
    onPickProduct: (id: string) => void;
    onPickCategory?: (id: string) => void;
    onClose: () => void;
}

/** A search box over the shop's sellable products (and, for triggers, its
 *  categories), opened in place under the field it fills. */
export function ProductSearch({ products, categories, excludeIds, onPickProduct, onPickCategory, onClose }: Props) {
    const { t } = useLanguage();
    const [query, setQuery] = useState("");

    const { rows, cats } = useMemo(() => {
        const q = query.trim().toLowerCase();
        const match = (text: string | null | undefined) => !q || (text ?? "").toLowerCase().includes(q);
        return {
            rows: products
                .filter((p) => !p.is_archived && !p.is_supply && !excludeIds?.has(p.id) && (match(p.name) || match(p.short_name)))
                .slice(0, MAX_ROWS),
            cats: (categories ?? []).filter((c) => !excludeIds?.has(c.id) && match(c.name)).slice(0, 12),
        };
    }, [products, categories, excludeIds, query]);

    return (
        <div className="flex flex-col gap-2 rounded-2xl border border-[var(--card-border)] p-2" data-testid="offers-product-search">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("offers.ed.search")}
                    className={`${FIELD} pl-9 pr-11`}
                    dir="auto"
                    data-testid="offers-product-search-input"
                />
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("offers.ed.close")}
                    className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-foreground"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            <div className="max-h-64 overflow-y-auto">
                {onPickCategory && cats.length > 0 && (
                    <>
                        <p className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("offers.ed.categories")}</p>
                        <ul>
                            {cats.map((c) => (
                                <li key={c.id}>
                                    <button
                                        type="button"
                                        onClick={() => onPickCategory(c.id)}
                                        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm text-foreground hover:bg-[var(--card-border)]/40"
                                        dir="auto"
                                    >
                                        <FolderOpen className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                                        {t("offers.card.category", { name: c.name })}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{t("offers.ed.products")}</p>
                    </>
                )}
                {rows.length === 0 ? (
                    <p className="px-2 py-6 text-center text-sm text-muted" dir="auto">
                        {t("offers.ed.searchEmpty")}
                    </p>
                ) : (
                    <ul>
                        {rows.map((p) => (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    onClick={() => onPickProduct(p.id)}
                                    className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1 text-left hover:bg-[var(--card-border)]/40"
                                    data-testid={`offers-pick-${p.id}`}
                                >
                                    <ProductThumb src={p.image_url} size={36} />
                                    <span className="min-w-0 flex-1 truncate text-sm text-foreground" dir="auto">
                                        {p.name}
                                    </span>
                                    <span className="shrink-0 text-xs tabular-nums text-muted">{formatIQD(storePrice(p))}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
