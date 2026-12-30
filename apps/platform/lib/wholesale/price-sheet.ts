import { shopPrice } from "@scheniders/shared/wholesale";
import { goodKey } from "./goods";
import type { PriceRulesToSave, PriceToSave } from "./calls";
import type { Good, Goods } from "./schemas";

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

/** The page as it stands with the edits on it. */
export function withEdits(goods: Goods, edits: PriceEdits): { rules: PriceRulesToSave; rows: PricedRow[] } {
    const rules = edits.rules ?? goods.settings;
    return {
        rules,
        rows: goods.items.map((item) => {
            const good = { ...item, ...edits.items[goodKey(item)] };
            return { ...good, key: goodKey(good), base: shopPrice(good, rules) };
        }),
    };
}

/** One good changed by hand. `price: null` puts it back on the percent. */
export function editItem(edits: PriceEdits, row: PricedRow, change: Partial<Pick<PriceToSave, "price" | "keep_online">>): PriceEdits {
    return { ...edits, items: { ...edits.items, [row.key]: { price: row.price, keep_online: row.keep_online, ...change } } };
}

/** The changed goods as the database takes them. */
export function itemsToSave(goods: Goods, edits: PriceEdits): PriceToSave[] {
    return goods.items.flatMap((g) => {
        const edit = edits.items[goodKey(g)];
        return edit ? [{ product_id: g.product_id, variant_id: g.variant_id, ...edit }] : [];
    });
}
