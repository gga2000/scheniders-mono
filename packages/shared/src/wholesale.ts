/**
 * The money rules of wholesale («الجملة») that a screen needs before anything is
 * saved: the price of a piece for one shop, which debts a payment closes, and
 * what a return is worth. The database holds the same rules and has the last
 * word (packages/supabase/migrations/20261230232033_wholesale_round_one.sql);
 * its test, tests/behaviour/wholesale.test.sql, and this file's test share their
 * examples.
 *
 * Import it as "@scheniders/shared/wholesale", never through the barrel: only
 * the wholesale pages need it.
 */

export const DOZEN = 12;
/** Prices are written in steps of 250 dinars, the smallest note in use. */
export const PRICE_STEP = 250;

/** A plain shop, or a big one that gets every piece a little cheaper. */
export type ShopLevel = "small" | "big";

export interface PriceRules {
    /** The wholesale price as a share of the online price: 50 = half. */
    price_percent: number;
    /** How much less a big shop pays for a piece. */
    big_off: number;
    /** From how many dozens of one product the piece gets cheaper by itself. */
    bulk_dozens: number;
    /** How much cheaper. 0 = never. */
    bulk_off: number;
}

export interface PricedGood {
    /** The price in the merchant's online store. */
    online: number;
    /** What it cost the merchant; null when never written. */
    cost: number | null;
    /** The wholesale price written by hand; null = it follows the percent. */
    price: number | null;
}

const toStep = (n: number) => Math.round(n / PRICE_STEP) * PRICE_STEP;
const upToStep = (n: number) => Math.ceil(n / PRICE_STEP) * PRICE_STEP;

/** What the percent alone gives: never under the cost, never under one step. */
export function percentPrice(good: Pick<PricedGood, "online" | "cost">, percent: number): number {
    return Math.max(toStep((good.online * percent) / 100), upToStep(good.cost ?? 0), PRICE_STEP);
}

/** The price of a piece for a plain shop. */
export function shopPrice(good: PricedGood, rules: PriceRules): number {
    return good.price ?? percentPrice(good, rules.price_percent);
}

/** Something the app takes off by itself never takes a price under the cost. Only the merchant's own hand does. */
function takeOff(good: PricedGood, base: number, off: number): number {
    const floor = Math.min(base, Math.max(good.cost ?? 0, PRICE_STEP));
    return Math.max(floor, base - off);
}

/** The price of a piece for a shop of this level, whatever the quantity. */
export function levelPrice(good: PricedGood, rules: PriceRules, level: ShopLevel): number {
    const base = shopPrice(good, rules);
    return level === "big" ? takeOff(good, base, rules.big_off) : base;
}

/** Whether this many pieces of one product earn the quantity price. A price agreed with the shop stays as agreed. */
export function getsBulk(rules: PriceRules, special: number | null | undefined, qty: number): boolean {
    return rules.bulk_off > 0 && special == null && qty >= rules.bulk_dozens * DOZEN;
}

/** The price of a piece on a list: the one agreed with this shop, else its level's, less what the quantity earns. */
export function priceFor(good: PricedGood, rules: PriceRules, level: ShopLevel, special: number | null | undefined, qty: number): number {
    if (special != null) return special;
    const off = (level === "big" ? rules.big_off : 0) + (getsBulk(rules, special, qty) ? rules.bulk_off : 0);
    return off ? takeOff(good, shopPrice(good, rules), off) : shopPrice(good, rules);
}

export function splitDozens(pieces: number): { dozens: number; pieces: number } {
    return { dozens: Math.floor(pieces / DOZEN), pieces: pieces % DOZEN };
}

/** Which debts a payment closes: the oldest first, as they are given. `over` is what is left of it after all of them. */
export function closeOldestFirst<D extends { left: number }>(debts: readonly D[], amount: number): { debts: (D & { pays: number; after: number })[]; over: number } {
    let rest = Math.max(0, amount);
    const closed = debts.map((debt) => {
        const pays = Math.min(rest, debt.left);
        rest -= pays;
        return { ...debt, pays, after: debt.left - pays };
    });
    return { debts: closed, over: rest };
}

/** Pieces of one product a shop still holds from one list, at that list's price. */
export interface HeldLot {
    source_id: string;
    product_id: string;
    variant_id: string | null;
    price: number;
    pieces: number;
}

/** A list's discount, and how much of it earlier returns already took back. */
export interface ListDiscount {
    source_id: string;
    off: number;
    /** The list before its discount. */
    total: number;
    back_value: number;
    back_off: number;
}

export interface ReturnPick {
    product_id: string;
    variant_id: string | null;
    qty: number;
}

/**
 * What a return is worth. Goods go back at the price of the list they came
 * from, the newest list first (`lots` is in that order), and take their share of
 * that list's discount with them: all of a list back is exactly zero.
 */
export function worthOfReturn(lots: readonly HeldLot[], discounts: readonly ListDiscount[], picks: readonly ReturnPick[]): { value: number; off: number; amount: number; pieces: number } {
    const bySource = new Map<string, number>();
    let pieces = 0;
    for (const pick of picks) {
        let want = pick.qty;
        for (const lot of lots) {
            if (want <= 0) break;
            if (lot.product_id !== pick.product_id || lot.variant_id !== pick.variant_id) continue;
            const take = Math.min(want, lot.pieces);
            want -= take;
            pieces += take;
            bySource.set(lot.source_id, (bySource.get(lot.source_id) ?? 0) + take * lot.price);
        }
    }
    let value = 0, off = 0;
    for (const [source, worth] of bySource) {
        value += worth;
        const list = discounts.find((d) => d.source_id === source);
        if (list && list.total > 0) off += Math.round(list.off * Math.min(1, (list.back_value + worth) / list.total)) - list.back_off;
    }
    return { value, off, amount: value - off, pieces };
}
