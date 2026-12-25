"use client";

import { Camera, Check, ImagePlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { searchShelf, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { ShelfRowFace } from "./shelf-row-face";
import { ShelfSearch } from "./shelf-search";

/** A list this long is searched, not scrolled: drawing more only slows a mid-range phone. */
export const MOST_ROWS = 60;

interface ShelfListProps {
    products: readonly ShelfProduct[];
    onPick: (product: ShelfProduct) => void;
    /** The chosen product, where the list is a choice; without it each row adds photos to its product. */
    chosen?: string | null;
    /** The photos come from the computer, not the camera. */
    files?: boolean;
}

/** The shop's products with their photo counts, those without a photo first. */
export function ShelfList({ products, onPick, chosen, files = false }: ShelfListProps) {
    const { t } = useLanguage();
    const [query, setQuery] = useState("");
    const found = useMemo(() => searchShelf(products, query), [products, query]);
    const Add = files ? ImagePlus : Camera;
    const choosing = chosen !== undefined;

    return (
        <div className="space-y-3">
            <ShelfSearch query={query} onChange={setQuery} />
            {found.length === 0 && <p className="px-1 py-6 text-center text-base text-[var(--foreground-muted)]">{t("photos.noMatch")}</p>}
            <ul className="divide-y divide-[var(--card-border)] overflow-hidden rounded-3xl bg-[var(--card-bg)] empty:hidden">
                {found.slice(0, MOST_ROWS).map((product) => {
                    const on = product.id === chosen;
                    return (
                        <li key={product.id}>
                            <button
                                type="button"
                                onClick={() => onPick(product)}
                                aria-pressed={choosing ? on : undefined}
                                className={cn("flex min-h-[72px] w-full items-center gap-3 px-3 py-2.5 text-start active:bg-foreground/5", on && "bg-foreground/5")}
                            >
                                <ShelfRowFace product={product} />
                                {choosing ? (
                                    <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border-2", on ? "border-foreground bg-foreground text-background" : "border-[var(--card-border)]")}>
                                        {on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
                                    </span>
                                ) : (
                                    <span className={cn("flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold", product.photos === 0 ? "bg-foreground text-background" : "bg-foreground/8 text-foreground")}>
                                        <Add className="h-4 w-4" aria-hidden />
                                        {t(product.photos > 0 ? "photos.shootMore" : files ? "photos.add.more" : "photos.shoot")}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
