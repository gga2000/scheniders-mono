import type { StockLane } from "@/lib/orders/stock-today";

/**
 * Quick stock edit from the «مخزون اليوم» board (tap a tile).
 *
 * The board shows what is LEFT (on hand minus confirmed orders), but the
 * database keeps what is ON HAND. So both ways of editing write the shelf,
 * and confirmed orders keep holding their units: nothing is counted twice.
 *
 * - add («ضيف»): units arrived. Raises on hand by N through
 *   adjust_product_stock (reason "received"), atomic against the current row.
 * - count («عدّ الرف»): the merchant counted the shelf. Replaces on hand
 *   through set_counted_stock (new) or set_counted_open_box (open box; the
 *   database nets out the open-box units confirmed orders hold).
 *
 * Open box has no add call: its pile moves on every confirm, so it is only
 * counted, never added to from a number read earlier.
 */

export type QuickPile = "new" | "open_box";
export type QuickMode = "add" | "count";

export type QuickWrite =
    | { kind: "add"; delta: number }
    | { kind: "count"; counted: number };

export interface QuickPlan {
    write: QuickWrite;
    onHandAfter: number;
    leftAfter: number;
}

/** The modes a pile offers: open box is counted only. */
export function quickModes(pile: QuickPile): readonly QuickMode[] {
    return pile === "new" ? ["add", "count"] : ["count"];
}

/**
 * What saving `amount` would write and show, or null when it would change
 * nothing or is not allowed (adding zero, counting the same number, a mode
 * the pile does not offer).
 */
export function quickPlan(lane: StockLane, pile: QuickPile, mode: QuickMode, amount: number): QuickPlan | null {
    if (!Number.isInteger(amount) || amount < 0) return null;
    if (!quickModes(pile).includes(mode)) return null;
    if (mode === "add") {
        if (amount === 0) return null;
        return { write: { kind: "add", delta: amount }, onHandAfter: lane.onHand + amount, leftAfter: lane.left + amount };
    }
    if (amount === lane.onHand) return null;
    return { write: { kind: "count", counted: amount }, onHandAfter: amount, leftAfter: amount - lane.reserved };
}

/** The quick amounts offered under the box when adding. */
export const QUICK_ADD_STEPS = [1, 5, 10, 20] as const;

/** A signed number as the board shows it: a real minus sign, never "-0". */
export function signed(n: number): string {
    return n < 0 ? `−${Math.abs(n)}` : String(n);
}
