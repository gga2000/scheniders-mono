// =============================================
// RETURNS COUNTED PIECE BY PIECE (many-item board, idea 15)
//
// A parcel of many pieces can come back short: the customer kept one, or the
// courier lost one. The returns desk counts what is in the bag, line by line.
// Pieces that came back go where the desk sends them (shelf, open box, write
// off); pieces that did not are written off, because they are no longer on
// the shelf. Each destination names the variant when the line has one, so a
// size's own stock moves, not the product's.
// =============================================

import { soldBy, type UnitLine } from "@scheniders/shared";
import type { ReturnDestination, ReturnItemDestination } from "@/lib/returns/process-return";

export interface CountableLine extends UnitLine {
    product_id?: string;
    variant_id?: string;
    is_open_box?: boolean;
    quantity: number;
}

/** How many of a line's pieces came back: the count the desk set, else all of them, never outside 0..quantity. */
export function backCount(line: CountableLine, counted: number | undefined): number {
    const all = Math.max(0, Math.round(line.quantity));
    if (counted === undefined || !Number.isFinite(counted)) return all;
    return Math.min(all, Math.max(0, Math.round(counted)));
}

/** Pieces that did not come back, across the order. A line sold by the kilo that came back short counts as one. */
export function missingPieces(lines: readonly CountableLine[], counts: Readonly<Record<number, number>>): number {
    return lines.reduce((sum, line, idx) => {
        const short = Math.max(0, Math.round(line.quantity)) - backCount(line, counts[idx]);
        return sum + (soldBy(line) ? Math.min(short, 1) : short);
    }, 0);
}

export function returnDestinations(
    lines: readonly CountableLine[],
    counts: Readonly<Record<number, number>>,
    destFor: (idx: number) => ReturnDestination,
): ReturnItemDestination[] {
    const out: ReturnItemDestination[] = [];
    lines.forEach((line, idx) => {
        if (!line.product_id) return;
        const ids = {
            product_id: line.product_id,
            ...(line.variant_id ? { variant_id: line.variant_id } : {}),
            ...(line.is_open_box ? { is_open_box: true } : {}),
        };
        const back = backCount(line, counts[idx]);
        const missing = Math.max(0, Math.round(line.quantity)) - back;
        if (back > 0) out.push({ ...ids, quantity: back, dest: destFor(idx) });
        if (missing > 0) out.push({ ...ids, quantity: missing, dest: "write_off", missing: true });
    });
    return out;
}
