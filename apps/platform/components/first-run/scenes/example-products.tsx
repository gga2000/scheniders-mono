"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { EXAMPLE_PRICES, PRODUCT_ICONS, TILES } from "./example-data";

interface Item {
    product: 1 | 2 | 3;
    tile: number;
    stock: number;
    /** How full the stock bar ends, 0 to 1. */
    left: number;
    state: "selling" | "low" | "out";
}

const ITEMS: readonly Item[] = [
    { product: 1, tile: 0, stock: 24, left: 0.7, state: "selling" },
    { product: 2, tile: 2, stock: 3, left: 0.12, state: "low" },
    { product: 3, tile: 4, stock: 16, left: 0.5, state: "selling" },
    { product: 2, tile: 3, stock: 0, left: 0, state: "out" },
    { product: 3, tile: 1, stock: 31, left: 0.85, state: "selling" },
    { product: 1, tile: 5, stock: 9, left: 0.3, state: "selling" },
    { product: 2, tile: 0, stock: 2, left: 0.08, state: "low" },
    { product: 3, tile: 2, stock: 12, left: 0.45, state: "selling" },
];

const STATE: Record<Item["state"], { chip: string; bar: string }> = {
    selling: { chip: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
    low: { chip: "bg-amber-50 text-amber-700", bar: "bg-amber-500" },
    out: { chip: "bg-red-50 text-red-700", bar: "bg-red-500" },
};

/** The Products page when a shop is running: photos, prices, and stock that goes down by itself. Pictures only. */
export function ExampleProducts({ count = 8 }: { count?: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none grid select-none grid-cols-2 gap-3 xl:grid-cols-4" aria-hidden="true" data-testid="example-products">
            {ITEMS.slice(0, count).map((item, i) => {
                const Icon = PRODUCT_ICONS[item.product];
                return (
                <div key={i} className={cn("overflow-hidden rounded-2xl bg-[var(--card-bg)]", i === 0 && "fr-drop")}>
                    <div className={cn("relative grid h-36 place-items-center", TILES[item.tile])}>
                        <Icon className="h-16 w-16 text-white/90 drop-shadow-[0_6px_14px_rgba(0,0,0,0.25)]" strokeWidth={1.5} />
                        <span dir={dir} className={cn("absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-xs font-bold", STATE[item.state].chip)}>
                            {t(`ex.stock.${item.state}`)}
                        </span>
                    </div>
                    <div className="grid gap-2 p-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-base font-extrabold tabular-nums text-foreground">{formatIQD(EXAMPLE_PRICES[item.product])}</span>
                            <span dir={dir} className="truncate text-sm font-bold text-foreground">{t(`ex.product.${item.product}`)}</span>
                        </div>
                        <span className="h-1.5 overflow-hidden rounded-full bg-[var(--background)]">
                            <span className={cn("fr-drain block h-full rounded-full", STATE[item.state].bar)} style={{ ["--fr-left" as string]: item.left }} />
                        </span>
                        <span dir={dir} className="text-left text-xs font-semibold text-muted-foreground">{t("ex.left", { count: item.stock })}</span>
                    </div>
                </div>
                );
            })}
        </div>
    );
}
