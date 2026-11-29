import { normalizeArabic, searchTokens } from "@scheniders/shared";
import type { Product } from "@/types/product";
import { sizesOnSale } from "./size-stock";

/**
 * What the shelf count («جرد المخزون») lists and saves.
 *
 * A product without sizes is counted on its own row. A product sold in sizes
 * keeps its stock on its sizes (Fermi B10: orders reserve and take the
 * size's units, returns put them back there), so it is counted size by size,
 * one line per size under the product, and each count is written to that
 * size through the same set_counted_stock / set_counted_open_box calls the
 * product page uses. Its own product row is never offered: nothing sells
 * from it.
 */

/** The piles a count can set: new units, and units whose box was opened. */
export type StockPile = "new" | "open_box";

/** What one count writes to: a product without sizes, or one size of a product. */
export interface CountTarget {
    productId: string;
    /** The size, for a product sold in sizes; null for a product without sizes. */
    variantId: string | null;
}

/** The numbers a line shows, and that decide whether it needs a count. */
export interface StockFigures {
    stock: number;
    reserved: number;
    /** Open box left to sell (already net of confirmed open-box orders). */
    openBox: number;
}

export interface CountLine extends CountTarget, StockFigures {
    /** The product's name, or the size's name under a product sold in sizes. */
    name: string;
    needsCount: boolean;
    /** Product and size names, SKUs and barcodes, folded for search. */
    searchText: string;
}

export interface CountGroup extends StockFigures {
    productId: string;
    name: string;
    /** Sold in sizes: one line per size on sale; otherwise one line for the product. */
    bySize: boolean;
    /** Some line can't be right as it stands. */
    needsCount: boolean;
    lines: CountLine[];
}

/** One count's identity: each line can carry a new and an open-box count in one save. */
export function countKey(target: CountTarget, pile: StockPile): string {
    return `${target.productId}:${target.variantId ?? ""}:${pile}`;
}

/** Stock that can't be right: below zero, below what confirmed orders hold, or open box oversold. */
export function needsCount({ stock, reserved, openBox }: StockFigures): boolean {
    return stock < 0 || stock < reserved || openBox < 0;
}

function searchTextOf(...parts: (string | null | undefined)[]): string {
    return normalizeArabic(parts.filter(Boolean).join(" "));
}

function countLine(target: CountTarget, name: string, figures: StockFigures, searchText: string): CountLine {
    return { ...target, name, ...figures, needsCount: needsCount(figures), searchText };
}

/**
 * The products a shelf count lists, worst first: a product whose stock can't
 * be right comes before the rest, then by name. Archived products, internal
 * supplies (counted on their own page) and catalogue fillers (not held in
 * stock) are left out. Sizes keep the merchant's order.
 */
export function buildCountGroups(products: readonly Product[]): CountGroup[] {
    const groups: CountGroup[] = [];
    for (const p of products) {
        if (p.is_archived || p.is_supply || p.is_filler) continue;
        const productText = [p.name, p.short_name, p.sku, p.barcode];
        const sizes = sizesOnSale(p);
        const lines =
            sizes.length > 0
                ? sizes.map((size) =>
                      countLine(
                          { productId: p.id, variantId: size.id },
                          size.name,
                          { stock: size.stock_quantity ?? 0, reserved: size.reserved_quantity ?? 0, openBox: size.open_box_quantity ?? 0 },
                          searchTextOf(...productText, size.name, size.sku, size.barcode),
                      ),
                  )
                : [
                      countLine(
                          { productId: p.id, variantId: null },
                          p.name,
                          { stock: p.stock_quantity ?? 0, reserved: p.reserved_quantity ?? 0, openBox: p.open_box_quantity ?? 0 },
                          searchTextOf(...productText),
                      ),
                  ];
        groups.push({
            productId: p.id,
            name: p.name,
            bySize: sizes.length > 0,
            stock: lines.reduce((n, l) => n + l.stock, 0),
            reserved: lines.reduce((n, l) => n + l.reserved, 0),
            openBox: lines.reduce((n, l) => n + l.openBox, 0),
            needsCount: lines.some((l) => l.needsCount),
            lines,
        });
    }
    return groups.sort((a, b) => Number(b.needsCount) - Number(a.needsCount) || a.name.localeCompare(b.name));
}

/**
 * Whether this shop keeps open-box stock: some line it counts holds open-box
 * units (a return put back as open box, an earlier count) or is short of them
 * (open box sold past what was counted). Only then does the count ask for an
 * open-box number on every line; a shop that never had an opened box is not
 * asked about one.
 */
export function usesOpenBox(groups: readonly CountGroup[]): boolean {
    return groups.some((g) => g.lines.some((l) => l.openBox !== 0));
}

/**
 * The groups and lines a search keeps. Every word must appear in the line's
 * product name, internal name, SKU or barcode, or in its size's name, SKU or
 * barcode, with Arabic spellings folded («حقيبه» finds «حقيبة»). A product
 * found by its own name keeps all its sizes; «تيشيرت M» keeps size M only.
 */
export function filterCountGroups(groups: readonly CountGroup[], query: string): CountGroup[] {
    const tokens = searchTokens(query);
    if (tokens.length === 0) return [...groups];
    return groups.flatMap((g) => {
        const lines = g.lines.filter((l) => tokens.every((token) => l.searchText.includes(token)));
        if (lines.length === 0) return [];
        return [lines.length === g.lines.length ? g : { ...g, lines }];
    });
}
