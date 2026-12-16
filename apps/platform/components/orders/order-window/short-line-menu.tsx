"use client";

import { ArrowLeftRight, PackageX, Split, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useProductsQuery } from "@/hooks/use-products-query";
import { pickedLine } from "@/lib/orders/order-catalogue";
import { swapOptions } from "@/lib/orders/short-lines";
import type { StockTodayItem } from "@/lib/orders/stock-today";
import { formatIQD } from "@/lib/utils";
import type { OrderItem } from "@/types/order";

const ACTION = "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-start transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-45";

/**
 * The red «ماكو بالرف» chip on a short line of the order window (many-item
 * board, ideas 8 and 9). On an open order it opens the three ways out: swap
 * the size for one on the shelf, take the line out, or send the rest now and
 * this line later as a new order. Every way only fills the edit; the merchant
 * saves it.
 */
export function ShortLineMenu({ line, left, stock, canAct, onSwap, onDrop, onLater }: {
    line: OrderItem;
    left: number;
    stock: readonly StockTodayItem[];
    canAct: boolean;
    onSwap: (next: OrderItem) => void;
    onDrop: () => void;
    onLater: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { data: products } = useProductsQuery();
    const product = products?.find((p) => p.id === line.product_id);
    const sizes = swapOptions(line, stock).flatMap((s) => {
        const variant = product?.variants?.find((v) => v.id === s.variantId);
        const lane = line.is_open_box ? s.openBox : s.fresh;
        return product && variant && lane ? [{ variant, left: lane.left }] : [];
    });
    const chip = (
        <span className="inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 text-[11px] font-bold text-white" data-testid="order-window-short">
            <PackageX className="h-3 w-3" aria-hidden="true" />
            <bdi dir={dir}>{t("manyItems.short.window")}</bdi>
        </span>
    );
    if (!canAct) return <span title={t("manyItems.short.left", { count: String(left) })}>{chip}</span>;
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button type="button" aria-label={t("manyItems.short.window")}>{chip}</button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} collisionPadding={16} className="z-[9999] w-[300px] max-w-[90vw] rounded-xl border-(--card-border) bg-[var(--card-bg)] p-1.5 shadow-xl">
                <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold text-red-600"><bdi dir={dir}>{t("manyItems.short.left", { count: String(left) })}</bdi></p>
                <div className="rounded-lg px-2.5 py-2">
                    <p className="flex items-center gap-2 text-sm font-bold"><ArrowLeftRight className="h-4 w-4 text-muted" aria-hidden="true" /><bdi dir={dir}>{t("manyItems.short.swap")}</bdi></p>
                    {sizes.length === 0 ? (
                        <p className="mt-1 text-xs text-muted"><bdi dir={dir}>{t("manyItems.short.swapNone")}</bdi></p>
                    ) : (
                        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="short-swap-sizes">
                            {sizes.map(({ variant, left: free }) => (
                                <button
                                    key={variant.id}
                                    type="button"
                                    onClick={() => product && onSwap({ ...line, ...pickedLine(product, variant, line.quantity, Boolean(line.is_open_box)) })}
                                    className="flex flex-col items-start rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-start hover:border-green-500"
                                >
                                    <span className="text-sm font-bold" dir="auto">{variant.name}</span>
                                    <span className="text-[11px] text-muted tabular-nums"><bdi dir={dir}>{t("manyItems.short.swapLeft", { count: String(free) })}</bdi></span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <button type="button" onClick={onDrop} className={ACTION} data-testid="short-drop">
                    <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span>
                        <span className="block text-sm font-bold"><bdi dir={dir}>{t("manyItems.short.drop")}</bdi></span>
                        <span className="block text-xs text-muted"><bdi dir={dir}>{t("manyItems.short.dropHint", { amount: formatIQD(line.price * line.quantity) })}</bdi></span>
                    </span>
                </button>
                <button type="button" onClick={onLater} className={ACTION} data-testid="short-later">
                    <Split className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span>
                        <span className="block text-sm font-bold"><bdi dir={dir}>{t("manyItems.short.later")}</bdi></span>
                        <span className="block text-xs text-muted"><bdi dir={dir}>{t("manyItems.short.laterHint")}</bdi></span>
                    </span>
                </button>
                <p className="border-t border-[var(--card-border)] px-2.5 pb-1 pt-2 text-[11px] text-muted"><bdi dir={dir}>{t("manyItems.short.saveHint")}</bdi></p>
            </PopoverContent>
        </Popover>
    );
}
