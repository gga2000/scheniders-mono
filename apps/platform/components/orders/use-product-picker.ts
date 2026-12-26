"use client";

import { useCallback, useMemo, useState } from "react";
import { normalizeArabic, productSoldBy, searchTokens } from "@scheniders/shared";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useRecentOrderLines } from "@/hooks/use-recent-order-lines";
import type { Product } from "@/lib/supabase";
import { foldUnitsSold, sortByRecentSales } from "@/lib/product-recent-sales";
import { pickedLine, sellableVariants } from "@/lib/orders/order-catalogue";
import type { PickedOrderLine } from "@/types/order";
import type { ProductVariant } from "@/types/product";

export interface ProductPickerProps {
    open: boolean;
    onClose: () => void;
    /** Everything picked, at once. */
    onPick: (lines: PickedOrderLine[]) => void;
}

/** One picked product, or one picked size or colour of it. */
export interface PickerLine {
    product: Product;
    /** The size or colour, for a product sold by variant. */
    variant: ProductVariant | null;
    quantity: number;
    isOpenBox: boolean;
}

export const pickerLineKey = (productId: string, variantId?: string | null) => (variantId ? `${productId}:${variantId}` : productId);

/** The list a product is picked from and what is picked so far. The computer's window and the phone's sheet both draw this. */
export function useProductPicker({ open, onClose, onPick }: ProductPickerProps) {
    const { products, loading, pending, error, refetch } = useProductsCrud();
    const { data: recentLines } = useRecentOrderLines(open);
    const [search, setSearch] = useState("");
    const [lines, setLines] = useState<Map<string, PickerLine>>(new Map());
    /** Products sold in sizes whose sizes are showing. */
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [fillerOpen, setFillerOpen] = useState(false);

    // Only show active (non-archived) products that are not supplies, split by
    // whether the shop actually keeps them in stock. Filler is catalogue depth,
    // orderable, but staff should reach real stock first, so it gets tucked
    // behind a collapsed group rather than padding out the everyday list.
    // Both lists lead with the last 30 days' top sellers (units sold), then the rest
    // in catalogue order. Until the sales load, the catalogue order shows as before.
    // Search reads the name, the short name and the codes, with letters that read
    // the same folded together (ى/ي، ة/ه، أ/ا): staff type what their keyboard offers.
    const tokens = useMemo(() => searchTokens(search), [search]);
    const isSearching = tokens.length > 0;
    const { mainProducts, fillerProducts, unitsSold } = useMemo(() => {
        const active = products.filter((p) => !p.is_archived && !p.is_supply);
        const units = recentLines ? foldUnitsSold(recentLines, active) : null;
        const sellable = units ? sortByRecentSales(active, units) : active;
        const matched = tokens.length > 0
            ? sellable.filter((p) => {
                const text = normalizeArabic([p.name, p.short_name, p.sku, p.barcode].filter(Boolean).join(" "));
                return tokens.every((token) => text.includes(token));
            })
            : sellable;
        return {
            mainProducts: matched.filter((p) => !p.is_filler),
            fillerProducts: matched.filter((p) => p.is_filler),
            unitsSold: units,
        };
    }, [products, tokens, recentLines]);

    // The everyday list in two parts when nothing is searched: what sold in the
    // last 30 days (already first, by units), then the rest.
    const soldCount = unitsSold ? mainProducts.filter((p) => (unitsSold.get(p.id) ?? 0) > 0).length : 0;

    const pickedProductIds = useMemo(() => new Set(Array.from(lines.values(), (line) => line.product.id)), [lines]);

    // These keep their identity, so a press draws one row of the list again and not all of them.
    const setLine = useCallback((key: string, change: (line: PickerLine | undefined) => PickerLine | null) => {
        setLines((prev) => {
            const next = new Map(prev);
            const line = change(next.get(key));
            if (line) next.set(key, line);
            else next.delete(key);
            return next;
        });
    }, []);

    /** A plain product toggles in or out; one sold in sizes shows or hides its sizes. */
    const toggleProduct = useCallback((product: Product) => {
        if (sellableVariants(product).length > 0) {
            setExpanded((prev) => {
                const next = new Set(prev);
                if (next.has(product.id)) next.delete(product.id);
                else next.add(product.id);
                return next;
            });
            return;
        }
        setLine(product.id, (line) => (line ? null : { product, variant: null, quantity: 1, isOpenBox: false }));
    }, [setLine]);

    /** How many of a product, or of one of its sizes: 0 takes it out. */
    const setQuantity = useCallback((product: Product, variant: ProductVariant | null, quantity: number) => {
        setLine(pickerLineKey(product.id, variant?.id), (line) => {
            if (quantity <= 0) return null;
            return line ? { ...line, quantity } : { product, variant, quantity, isOpenBox: false };
        });
    }, [setLine]);

    const setOpenBox = useCallback((key: string, isOpenBox: boolean) => setLine(key, (line) => (line ? { ...line, isOpenBox } : null)), [setLine]);

    const picked = Array.from(lines.values());

    const close = () => {
        setSearch("");
        setLines(new Map());
        setExpanded(new Set());
        onClose();
    };

    const confirm = () => {
        onPick(picked.map(({ product, variant, quantity, isOpenBox }) => pickedLine(product, variant, quantity, isOpenBox)));
        close();
    };

    return {
        search,
        setSearch,
        tokens,
        isSearching,
        /** The products have never arrived on this device; true before the shop is known too. */
        pending,
        loading,
        failed: Boolean(error) && products.length === 0,
        refetch,
        mainProducts,
        fillerProducts,
        unitsSold,
        soldCount,
        showParts: !isSearching && soldCount > 0,
        totalShown: mainProducts.length + fillerProducts.length,
        setFillerOpen,
        // Derived, not stored: searching a real product name and being told there
        // is nothing, with the answer one collapsed click away, is the failure
        // this guards against.
        fillerExpanded: fillerOpen || (isSearching && mainProducts.length === 0),
        selectedFillerCount: fillerProducts.filter((p) => pickedProductIds.has(p.id)).length,
        lines,
        expanded,
        toggleProduct,
        setQuantity,
        setOpenBox,
        totalSelected: lines.size,
        totalPieces: picked.reduce((sum, { product, quantity }) => sum + (productSoldBy(product) ? 1 : quantity), 0),
        totalValue: picked.reduce((sum, { product, variant, quantity }) => sum + (variant?.price ?? product.price) * quantity, 0),
        confirm,
        close,
    };
}

export type ProductPickerModel = ReturnType<typeof useProductPicker>;
