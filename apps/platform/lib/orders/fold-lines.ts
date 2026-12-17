// =============================================
// FOLD SIZES OF ONE PRODUCT (display-time only)
//
// A clothing order often holds the same shirt in M, L and XL: three stored
// lines. On a card, a label or a pick list those read as three different
// products and push everything else behind «+N». Here lines of the same
// product that differ only by size or colour become one entry:
// «تيشيرت ×3 · M L XL». Stored lines are never rewritten; editors keep them.
//
// Only lines that carry a variant fold. A line with a bundle (box pieces), a
// gift wrap or the open-box flag keeps its own entry, because the packer must
// see that difference on its own line, and so does a line sold by the kilo,
// metre or litre: its quantity counts steps, not pieces.
// =============================================

import { soldBy, type UnitLine } from "@scheniders/shared";

/** The fields the fold reads. Everything else rides along on `lines`. */
export interface FoldableLine extends UnitLine {
    name: string;
    quantity: number;
    variant_name?: string | null;
    product_id?: string | null;
    box_pieces?: readonly unknown[] | null;
    gift_wrap?: boolean | null;
    is_open_box?: boolean | null;
    note?: string | null;
}

export interface FoldedSize {
    label: string;
    quantity: number;
}

export interface FoldedLine<T extends FoldableLine> {
    name: string;
    /** Pieces across every folded line. */
    quantity: number;
    /** The stored lines this entry stands for, in order. One for a plain line. */
    lines: T[];
    /** Sizes in first-seen order; empty when the entry is one plain line. */
    sizes: FoldedSize[];
}

const foldable = (line: FoldableLine): boolean =>
    Boolean(line.variant_name?.trim()) &&
    !(Array.isArray(line.box_pieces) && line.box_pieces.length > 0) &&
    line.gift_wrap !== true &&
    line.is_open_box !== true &&
    !line.note?.trim() &&
    !soldBy(line) &&
    Number.isFinite(line.quantity);

/** Same product: the product id when both lines have one, otherwise the exact name. */
const productKey = (line: FoldableLine): string => (line.product_id ? `id:${line.product_id}` : `name:${line.name}`);

export function foldOrderLines<T extends FoldableLine>(lines: readonly T[]): FoldedLine<T>[] {
    const out: FoldedLine<T>[] = [];
    const byProduct = new Map<string, FoldedLine<T>>();
    for (const line of lines) {
        if (!foldable(line)) {
            out.push({ name: line.name, quantity: line.quantity, lines: [line], sizes: [] });
            continue;
        }
        const key = productKey(line);
        const label = (line.variant_name ?? "").trim();
        const entry = byProduct.get(key);
        if (!entry) {
            const fresh: FoldedLine<T> = { name: line.name, quantity: line.quantity, lines: [line], sizes: [{ label, quantity: line.quantity }] };
            byProduct.set(key, fresh);
            out.push(fresh);
            continue;
        }
        entry.quantity += line.quantity;
        entry.lines.push(line);
        const size = entry.sizes.find((s) => s.label === label);
        if (size) size.quantity += line.quantity;
        else entry.sizes.push({ label, quantity: line.quantity });
    }
    return out;
}

/** «M L×2 XL»: each size once, with its count only when it is more than one. */
export function foldedSizesText(sizes: readonly FoldedSize[]): string {
    return sizes.map((s) => (s.quantity > 1 ? `${s.label}×${s.quantity}` : s.label)).join(" ");
}

/** Pieces in an order, whatever its lines. A line sold by the kilo or metre is one piece (one bag, one roll), whatever its amount. */
export function totalPieces(lines: readonly (UnitLine & { quantity: number })[]): number {
    return lines.reduce((sum, line) => sum + (!Number.isFinite(line.quantity) ? 0 : soldBy(line) ? 1 : line.quantity), 0);
}

/** From this many lines the order windows list them as a tight table (many-item board, idea 6): six products fit without scrolling. */
export const LINE_TABLE_FROM = 4;
