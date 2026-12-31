import { costAtRate, shopPrice } from "@scheniders/shared/wholesale";
import { goodKey } from "./goods";
import type { PriceRulesToSave, PriceToSave } from "./calls";
import type { Good, Goods, GoodsSettings } from "./schemas";

/** What the merchant is changing on the goods page, over what is saved: the rules for all, and some goods by hand. */
export interface PriceEdits {
    rules: PriceRulesToSave | null;
    items: Record<string, Pick<PriceToSave, "price" | "keep_online">>;
}
export const NO_EDITS: PriceEdits = { rules: null, items: {} };

export type PricedRow = Good & {
    key: string;
    /** The price for a plain shop, by hand or by the percent. */
    base: number;
};

/** The page as it stands with the edits on it. What is written now is written at today's dollar, and follows it from here on. */
export function withEdits(goods: Goods, edits: PriceEdits): { rules: GoodsSettings; rows: PricedRow[] } {
    const { settings } = goods;
    const newPercent = edits.rules !== null && edits.rules.price_percent !== settings.price_percent;
    const rules: GoodsSettings = { ...settings, ...edits.rules, percent_rate: newPercent ? settings.price_rate : settings.percent_rate };
    return {
        rules,
        rows: goods.items.map((item) => {
            const edit = edits.items[goodKey(item)];
            const good = edit ? { ...item, ...edit, at_rate: settings.price_rate } : item;
            return { ...good, key: goodKey(good), base: shopPrice(good, rules) };
        }),
    };
}

/** The rules changed: only what the merchant sets, the dollar is saved on its own. */
export function editRules(edits: PriceEdits, rules: GoodsSettings, change: Partial<PriceRulesToSave>): PriceEdits {
    const { price_percent, big_off, bulk_dozens, bulk_off } = rules;
    return { ...edits, rules: { price_percent, big_off, bulk_dozens, bulk_off, ...change } };
}

/** One good changed by hand. `price: null` puts it back on the percent. A price that stays is sent as it stands today, not as it was once written. */
export function editItem(edits: PriceEdits, row: PricedRow, change: Partial<Pick<PriceToSave, "price" | "keep_online">>): PriceEdits {
    return { ...edits, items: { ...edits.items, [row.key]: { price: row.price === null ? null : row.base, keep_online: row.keep_online, ...change } } };
}

/** The changed goods as the database takes them. */
export function itemsToSave(goods: Goods, edits: PriceEdits): PriceToSave[] {
    return goods.items.flatMap((g) => {
        const edit = edits.items[goodKey(g)];
        return edit ? [{ product_id: g.product_id, variant_id: g.variant_id, ...edit }] : [];
    });
}

/** A dollar in the Iraqi market, in dinars. */
export const RATE = { least: 1000, most: 2500, step: 10 } as const;
/** A new dollar further than this from the last one is asked about. */
const FAR = 0.08;

/** The market says 155,000 for a hundred dollars, or 1,550 for one: both are read. null = it is not a dollar. */
export function readRate(typed: number): number | null {
    const rate = typed >= RATE.least * 100 ? Math.round(typed / 100) : typed;
    return rate >= RATE.least && rate <= RATE.most ? rate : null;
}

export const isFar = (rate: number, last: number | null): boolean => last !== null && Math.abs(rate - last) / last > FAR;

export interface RateRow {
    key: string;
    good: Good;
    cost: number | null;
    /** The price for a plain shop now, and with the new dollar. */
    before: number;
    after: number;
}

/** What a new dollar does to every price, before it is saved. The first one ever written moves nothing: there is nothing to move from. */
export function ratePreview(goods: Goods, rate: number, { follow, costs }: { follow: boolean; costs: boolean }): { rows: RateRow[]; changed: RateRow[]; average: number } {
    const { settings } = goods;
    const from = settings.price_rate;
    const moves = follow && from !== null;
    const rules = moves ? { ...settings, price_rate: rate } : settings;
    const rows = goods.items.map((good): RateRow => {
        const cost = moves && costs ? costAtRate(good.cost, from, rate) : good.cost;
        return { key: goodKey(good), good, cost, before: shopPrice(good, settings), after: shopPrice({ ...good, cost }, rules) };
    });
    const changed = rows.filter((row) => row.after !== row.before);
    const average = changed.length ? Math.round(changed.reduce((sum, row) => sum + Math.abs(row.after - row.before), 0) / changed.length / RATE.step) * RATE.step : 0;
    return { rows, changed, average };
}
