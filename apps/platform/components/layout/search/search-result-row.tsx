"use client";

import { ChevronRight, Hash, Phone, ShoppingBag, User } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { OrderPlacementBadge } from "@/components/orders/order-placement-badge";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon } from "@/lib/order-status-icons";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { Marked } from "./marked";
import type { SearchResult } from "./search-rows";

const LOOK = {
    order: { icon: Hash, tile: "bg-[var(--pastel-yellow)] text-amber-900" },
    customer: { icon: User, tile: "bg-[var(--pastel-green)] text-green-900" },
    product: { icon: ShoppingBag, tile: "bg-[var(--pastel-mint)] text-teal-900" },
};

export function SearchStatusBadge({ order }: { order: Pick<Order, "status" | "is_return"> }) {
    const statusLabel = useStatusLabel();
    return (
        <span className={cn("inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold", getStatusBadgeStyle(order.status))}>
            <OrderStatusIcon status={order.status} isReturn={order.is_return} className="h-2.5 w-2.5" />
            {statusLabel(order.status, order.is_return)}
        </span>
    );
}

/** An order, a customer or a product the search found. `recent`: opened earlier, so what may have changed since is left out. */
export function SearchResultRow({ result, query, active, recent, ...row }: {
    result: SearchResult;
    query: string;
    active: boolean;
    recent: boolean;
} & Pick<React.ComponentProps<"button">, "id" | "onClick" | "onMouseMove">) {
    const { icon: Icon, tile } = LOOK[result.type];
    const photo = result.type === "product" ? result.product.image_url : undefined;
    return (
        <button
            type="button"
            role="option"
            aria-selected={active}
            tabIndex={-1}
            {...row}
            className={cn("w-full flex items-center gap-3 px-4 py-2.5 text-left", active && "bg-background")}
        >
            {photo ? (
                <ThumbImg size={40} src={photo} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
            ) : (
                <span className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", tile)}>
                    <Icon className="w-5 h-5" />
                </span>
            )}
            <span className="flex-1 min-w-0">
                <span className="block font-semibold text-foreground truncate"><Marked text={result.title} query={query} /></span>
                <span className="text-sm text-muted truncate flex items-center gap-2">
                    {result.type !== "product" && <Phone className="w-3 h-3 shrink-0" />}
                    <span><Marked text={result.subtitle} query={result.type === "product" ? "" : query} /></span>
                    {result.type === "order" && !recent && (
                        <>
                            <SearchStatusBadge order={result.order} />
                            <OrderPlacementBadge order={result.order} />
                        </>
                    )}
                </span>
            </span>
            {result.meta && !recent && <span className="shrink-0 text-sm font-medium text-foreground tabular-nums">{result.meta}</span>}
            <ChevronRight className={cn("w-4 h-4 shrink-0 text-muted-foreground", !active && "opacity-0")} />
        </button>
    );
}
