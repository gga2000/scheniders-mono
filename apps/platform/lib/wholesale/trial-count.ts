import type { CountedGood } from "./calls";
import type { TrialGood } from "./schemas";

export interface Count {
    /** Goods nobody wrote a number for yet. */
    waiting: TrialGood[];
    /** Every good with what it should have and what is there, as the database checks it. */
    items: CountedGood[];
    /** Pieces that are missing, so they were sold, and what they add to the account. */
    sold: number;
    value: number;
    /** Pieces still there. */
    stays: number;
}

/** A visit to a shop that holds goods on trial. `left` is what was counted, by item_ref; a good not counted yet is not in it. */
export function countOf(goods: readonly TrialGood[], left: Readonly<Record<string, number>>): Count {
    const items = goods.map((g) => ({ item_ref: g.item_ref, had: g.pieces, left: Math.max(0, Math.min(g.pieces, left[g.item_ref] ?? g.pieces)) }));
    return {
        waiting: goods.filter((g) => left[g.item_ref] === undefined),
        items,
        sold: items.reduce((sum, i) => sum + i.had - i.left, 0),
        value: goods.reduce((sum, g, i) => sum + (g.pieces - items[i].left) * g.price, 0),
        stays: items.reduce((sum, i) => sum + i.left, 0),
    };
}
