"use client";

import { useMemo } from "react";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useRecentOrderLines } from "@/hooks/use-recent-order-lines";
import type { Product } from "@/lib/supabase";
import { foldUnitsSold, sortByRecentSales, topSellers } from "@/lib/product-recent-sales";
import { pickedLine, plainLineIndex, sellableVariants } from "@/lib/orders/order-catalogue";
import type { OrderItem, PickedOrderLine } from "@/types/order";

interface QuickAddArgs {
    /** The order's lines, to say how many of each offered product it already holds. */
    items: readonly OrderItem[];
    /** A product the order does not hold yet, as one new-box unit. */
    onAdd: (line: PickedOrderLine) => void;
    /** One more of a line the order already holds. */
    onQuantity: (index: number, quantity: number) => void;
    /** Open the full list, for a product sold in sizes: one press cannot choose the size. */
    onBrowse: () => void;
    /** How many products are offered. */
    limit: number;
    /** Offer the first of the everyday stock too when fewer than `limit` have sold lately. */
    fill?: boolean;
}

export interface QuickAddOffer {
    product: Product;
    /** What staff call it: the short name when it has one. */
    label: string;
    /** How many of it the order holds, in all its lines. */
    inOrder: number;
    /** Sold in sizes or colours, so a press opens the list. */
    sized: boolean;
    add: () => void;
}

/** The products a shop adds to most of its orders, each in one press: the most ordered of the last 30 days, best first. */
export function useQuickAdd({ items, onAdd, onQuantity, onBrowse, limit, fill = false }: QuickAddArgs): QuickAddOffer[] {
    const { products } = useProductsCrud();
    const { data: recentLines } = useRecentOrderLines(true);

    const offered = useMemo(() => {
        // Until the sales are in, nothing is offered: a row that reorders under a thumb adds the wrong product.
        if (!recentLines) return [];
        // Sales are attributed across everything on sale, as the list does, then the everyday stock is offered.
        const active = products.filter((product) => !product.is_archived && !product.is_supply);
        const everyday = active.filter((product) => !product.is_filler);
        const units = foldUnitsSold(recentLines, active);
        return fill ? sortByRecentSales(everyday, units).slice(0, limit) : topSellers(everyday, units, limit);
    }, [products, recentLines, limit, fill]);

    return offered.map((product) => {
        const sized = sellableVariants(product).length > 0;
        return {
            product,
            label: product.short_name?.trim() || product.name,
            inOrder: items.reduce((sum, item) => sum + (item.product_id === product.id ? Number(item.quantity) || 0 : 0), 0),
            sized,
            add: () => {
                if (sized) {
                    onBrowse();
                    return;
                }
                const index = plainLineIndex(items, product.id);
                if (index >= 0) onQuantity(index, (Number(items[index].quantity) || 0) + 1);
                else onAdd(pickedLine(product, null, 1, false));
            },
        };
    });
}
