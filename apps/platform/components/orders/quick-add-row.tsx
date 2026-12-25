"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Layers, Package, Plus, Zap } from "lucide-react";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useQuickAdd } from "@/hooks/use-quick-add";
import type { OrderItem, PickedOrderLine } from "@/types/order";

/** How many products the row offers: four sit on one line of the order window's products card. */
const QUICK_ADD_LIMIT = 4;

interface QuickAddRowProps {
    /** The order's lines, to show how many of each offered product it already holds. */
    items: readonly OrderItem[];
    /** A product the order does not hold yet, as one new-box unit. */
    onAdd: (line: PickedOrderLine) => void;
    /** One more of a line the order already holds. */
    onQuantity: (index: number, quantity: number) => void;
    /** Open the full list, for a product sold in sizes: one press cannot choose the size. */
    onBrowse: () => void;
    className?: string;
}

/**
 * The shop's most ordered products of the last 30 days, each added to the
 * order in one press. Most orders hold one of a handful of products, so this
 * row saves opening the list for them. It is one line high and shows nothing
 * for a shop with no recent sales: the list is always a button away.
 */
export function QuickAddRow({ items, onAdd, onQuantity, onBrowse, className }: QuickAddRowProps) {
    const { t } = useLanguage();
    const top = useQuickAdd({ items, onAdd, onQuantity, onBrowse, limit: QUICK_ADD_LIMIT });
    if (top.length === 0) return null;

    return (
        <div data-quick-add="" className={cn("flex flex-wrap items-center gap-2", className)}>
            <span title={t("orders.quickAdd.hint")} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted max-md:basis-full max-md:text-[14px]">
                <Zap aria-hidden="true" className="h-3.5 w-3.5" />
                {t("orders.quickAdd.title")}
            </span>

            {top.map(({ product, label, inOrder, sized, add }) => {
                return (
                    <button
                        key={product.id}
                        type="button"
                        onClick={add}
                        data-testid="quick-add"
                        data-in-order={inOrder > 0 ? inOrder : undefined}
                        title={product.name}
                        aria-label={t("orders.quickAdd.add", { name: label })}
                        className={cn(
                            "inline-flex h-[46px] min-w-[118px] max-w-[190px] flex-1 basis-0 items-center gap-2.5 rounded-[14px] border py-1 ps-1 pe-2.5 text-start transition-colors max-md:h-[56px] max-md:min-w-[45%] max-md:max-w-none",
                            inOrder > 0
                                ? "border-green-600 bg-green-50 shadow-[inset_0_0_0_1px_#16a34a] dark:bg-green-400/10"
                                : "border-[var(--card-border)] bg-[var(--card-bg)] hover:border-green-500",
                        )}
                    >
                        <span className="relative shrink-0">
                            {product.image_url ? (
                                <ThumbImg size={36} loading="lazy" decoding="async" src={product.image_url} alt="" className="h-9 w-9 rounded-[10px] object-cover" />
                            ) : (
                                <span className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ backgroundColor: product.tag_color || "#e5e7eb" }}>
                                    <Package aria-hidden="true" className="h-4 w-4 text-white/80" />
                                </span>
                            )}
                            {/* On the photo's corner, so the name keeps the chip's width. */}
                            <span
                                aria-hidden="true"
                                className="absolute -bottom-1 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-green-600 px-1 text-[10.5px] font-extrabold leading-none text-white tabular-nums ring-2 ring-[var(--card-bg)]"
                            >
                                {inOrder > 0 ? `×${inOrder}` : sized ? <Layers className="h-2.5 w-2.5" /> : <Plus className="h-3 w-3" />}
                            </span>
                        </span>
                        <span className="flex min-w-0 flex-col">
                            <span dir="auto" className="truncate text-left text-[12.5px] font-bold leading-tight text-foreground max-md:text-start max-md:text-[14px]">{label}</span>
                            <span className="text-[11px] leading-tight text-muted tabular-nums max-md:text-[13px]">{formatIQD(product.price)}</span>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
