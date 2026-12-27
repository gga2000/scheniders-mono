"use client";

import { ShoppingBag } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { useLanguage } from "@/components/providers/language-provider";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { formatStockCount } from "@/types/product";
import { Marked } from "./marked";
import { initialOf, personField } from "./search-look";
import { QUIET, SearchRowShell, type SearchRowProps } from "./search-row-shell";
import { stockShown, type SearchResult } from "./search-rows";

export function SearchStatusBadge({ order }: { order: Pick<Order, "status" | "is_return"> }) {
    const statusLabel = useStatusLabel();
    return (
        <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", getStatusBadgeStyle(order.status))}>
            <OrderStatusIcon status={order.status} isReturn={order.is_return} className="h-3 w-3" />
            {statusLabel(order.status, order.is_return)}
        </span>
    );
}

/** A product's photo, or a bag where it has none. `more`: how many other products are with it. */
export function ProductPhoto({ src, size, more = 0 }: { src?: string; size: number; more?: number }) {
    return (
        <span className="relative shrink-0" style={{ width: size, height: size }}>
            {src ? (
                <ThumbImg size={size} src={src} alt="" className="h-full w-full rounded-xl object-cover" />
            ) : (
                <span className="flex h-full w-full items-center justify-center rounded-xl bg-[#e8cfa6] text-[#1d1715]"><ShoppingBag className="h-5 w-5" /></span>
            )}
            {more > 0 && (
                <span className="absolute -bottom-1 -right-1 rounded-full bg-[#d91f36] px-1.5 text-[10px] font-bold leading-4 text-white ring-2 ring-(--card-bg) group-aria-selected/row:ring-[#1d1715] dark:group-aria-selected/row:ring-white">+{more}</span>
            )}
        </span>
    );
}

/** An order, a customer or a product the search found. `recent`: opened earlier, so what may have changed since is left out. */
export function SearchResultRow({ result, recent, query, ...shell }: SearchRowProps & { result: SearchResult; recent: boolean }) {
    const { t } = useLanguage();
    const person = result.type === "customer" ? personField(result.id) : null;
    const stock = result.type === "product" && !recent ? stockShown(result.product) : null;
    return (
        <SearchRowShell {...shell} className="py-2">
            {person ? (
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold" style={{ background: person.sky, color: person.ink }}>{initialOf(result.title)}</span>
            ) : result.type === "order" ? (
                <ProductPhoto size={44} src={result.order.items?.find((item) => item.image_url)?.image_url} more={(result.order.items?.length ?? 1) - 1} />
            ) : (
                <ProductPhoto size={44} src={result.type === "product" ? result.product.image_url : undefined} />
            )}
            <span className="min-w-0 flex-1">
                {/* The line takes its direction from the name itself, so a long Arabic one is cut at its end, not at its first word. */}
                <bdi className="block truncate text-left text-[15px] font-semibold"><Marked text={result.title} query={query} /></bdi>
                <span className={cn("block truncate text-[13px] tabular-nums", QUIET)}>
                    {result.type === "product"
                        ? stock !== null && <bdi>{t("search.available")}: {formatStockCount(stock)}</bdi>
                        : <Marked text={result.subtitle} query={query} />}
                </span>
            </span>
            {result.meta && (!recent || result.type === "product") && (
                <span className="flex shrink-0 flex-col items-end gap-1">
                    <bdi className={cn("text-sm tabular-nums", result.type === "customer" ? QUIET : "font-bold")}>{result.meta}</bdi>
                    {result.type === "order" && (
                        // The picked row is white in dark mode, and these are see-through there: they keep the dark of the other rows behind them.
                        <span className="flex items-center gap-1 rounded-full dark:group-aria-selected/row:bg-(--card-bg)">
                            <OrderPlacementBadge order={result.order} />
                            <SearchStatusBadge order={result.order} />
                        </span>
                    )}
                </span>
            )}
        </SearchRowShell>
    );
}
