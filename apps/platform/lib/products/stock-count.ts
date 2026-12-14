import { normalizeArabic, searchTokens } from "@scheniders/shared";
import type { Product } from "@/types/product";
import type { StockTodayItem } from "@/lib/orders/stock-today";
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

/**
 * The note a count leaves on the product's stock history, saying where the
 * number was set. It is stored as written here, the same for every member
 * whatever their language, and shown in the reader's language
 * (stockNoteLabel). A note someone typed is shown as they typed it.
 */
export const COUNT_NOTE = {
    /** «جرد المخزون»; a count of one size adds « · » and the size's name. */
    stockCount: "Stock count",
    /** The stock box on the product page. */
    productPage: "Product editor",
    /** A tile tapped on the Orders page «مخزون اليوم» board; a size adds « · » and its name. */
    stockToday: "Stock today",
} as const;

const SIZE_PART = " · ";

/** The note a shelf count of this line writes: with the size's name for a size, as inventory_history keeps no size. */
export function stockCountNote(line: Pick<CountLine, "variantId" | "name">): string {
    return line.variantId ? `${COUNT_NOTE.stockCount}${SIZE_PART}${line.name}` : COUNT_NOTE.stockCount;
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** A stock-history note in the reader's language; any other note as it was written. */
export function stockNoteLabel(notes: string, t: Translate): string {
    if (notes === COUNT_NOTE.stockCount) return t("products.ed.inv.note.stockCount");
    const sizePrefix = `${COUNT_NOTE.stockCount}${SIZE_PART}`;
    if (notes.startsWith(sizePrefix) && notes.length > sizePrefix.length) {
        return t("products.ed.inv.note.stockCountSize", { size: notes.slice(sizePrefix.length) });
    }
    if (notes === COUNT_NOTE.productPage) return t("products.ed.inv.note.productPage");
    if (notes === COUNT_NOTE.stockToday) return t("products.ed.inv.note.stockToday");
    const todayPrefix = `${COUNT_NOTE.stockToday}${SIZE_PART}`;
    if (notes.startsWith(todayPrefix) && notes.length > todayPrefix.length) {
        return t("products.ed.inv.note.stockTodaySize", { size: notes.slice(todayPrefix.length) });
    }
    return notes;
}

/** The note a quick edit on the «مخزون اليوم» board writes: with the size's name for a size. */
export function stockTodayNote(sizeName: string | null): string {
    return sizeName ? `${COUNT_NOTE.stockToday}${SIZE_PART}${sizeName}` : COUNT_NOTE.stockToday;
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
 * stock) are left out. Sizes come in the merchant's order, the same as on the
 * product page and in the order picker (bySizeOrder).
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
 * Some line the count lists has open box left to sell (a return put back as
 * open box, an earlier count) or is short of it (open box sold past what was
 * counted). The products show this at once; it is not the whole answer to
 * whether the shop keeps open box (asksOpenBox).
 */
export function usesOpenBox(groups: readonly CountGroup[]): boolean {
    return groups.some((g) => g.lines.some((l) => l.openBox !== 0));
}

/** What the stock-today read (get_stock_today) has told the count about open box. */
export interface OpenBoxActivity {
    /** Its lines, once read. */
    lines?: readonly Pick<StockTodayItem, "openBox">[];
    /** The read failed. */
    failed: boolean;
}

/**
 * Whether the count asks for new and open box on every line: when the shop
 * keeps open box. A shop that never had an opened box is asked for one
 * number per line.
 *
 * The products' own numbers miss open box that confirmed orders hold.
 * Confirming an open-box order takes its unit off open_box_quantity at once,
 * but the unit stays on the shelf until the order ships, and shipping it
 * never moves the new pile. A shop whose open box is all held reads 0 on
 * every product; asked for one number, the merchant counts the opened unit as
 * new, and it stays in stock after its order ships. So the count also asks
 * wherever the stock-today view shows an open-box lane
 * (lib/orders/stock-today.ts): open box left or held by confirmed orders, or
 * open-box orders waiting or placed today. Until that read answers the
 * products decide; when it fails the count asks, as it always did before.
 */
export function asksOpenBox(groups: readonly CountGroup[], activity: OpenBoxActivity): boolean {
    if (usesOpenBox(groups)) return true;
    if (activity.lines) return activity.lines.some((line) => line.openBox !== null);
    return activity.failed;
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
