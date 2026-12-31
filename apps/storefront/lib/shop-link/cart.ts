import { DOZEN } from "@scheniders/shared/wholesale";
import type { ShopAsk, ShopGood } from "./page-data";

/** The list a shop puts together on its page, in dozens. Pure: how it is kept and sent is elsewhere. */

/** Good key → dozens. */
export type Dozens = Readonly<Record<string, number>>;

export const goodKey = (good: { product_id: string; variant_id: string | null }): string => (good.variant_id ? `${good.product_id}:${good.variant_id}` : good.product_id);

/** What wholesale_link_goods writes for "a lot". */
const PLENTY = 99;
/** The most of one good a list can hold (wholesale_link_ask: 12,000 pieces). */
const MOST = 1000;

/** The most dozens of it the shop can ask for now. */
export const mostOf = (good: Pick<ShopGood, "dozens">): number => (good.dozens >= PLENTY ? MOST : good.dozens);

/** The price of a piece when it takes this many dozens. */
export const priceAt = (good: Pick<ShopGood, "price" | "bulk_price">, dozens: number, bulkDozens: number): number => (dozens >= bulkDozens ? good.bulk_price : good.price);

export interface CartLine {
  key: string;
  good: ShopGood;
  dozens: number;
  price: number;
  amount: number;
}

export interface CartView {
  lines: CartLine[];
  dozens: number;
  total: number;
  /** Something it picked is gone, or there is less of it now. */
  short: boolean;
}

/** The list as it can go out this minute: today's prices, and no more than there is. */
export function viewCart(goods: readonly ShopGood[], dozens: Dozens, bulkDozens: number): CartView {
  const lines: CartLine[] = [];
  let left = Object.values(dozens).filter((many) => many > 0).length;
  let short = false;
  for (const good of goods) {
    if (left === 0) break;
    const key = goodKey(good);
    const wanted = dozens[key] ?? 0;
    if (wanted <= 0) continue;
    left -= 1;
    const many = Math.min(wanted, mostOf(good));
    if (many < wanted) short = true;
    if (many === 0) continue;
    const price = priceAt(good, many, bulkDozens);
    lines.push({ key, good, dozens: many, price, amount: many * DOZEN * price });
  }
  return { lines, dozens: lines.reduce((sum, l) => sum + l.dozens, 0), total: lines.reduce((sum, l) => sum + l.amount, 0), short: short || left > 0 };
}

export interface SentItem {
  product_id: string;
  variant_id: string | null;
  qty: number;
  price: number;
}

export const itemsOf = (view: Pick<CartView, "lines">): SentItem[] =>
  view.lines.map(({ good, dozens, price }) => ({ product_id: good.product_id, variant_id: good.variant_id, qty: dozens * DOZEN, price }));

/** A list that did not go through, back among what it is picking. What it picked meanwhile stays. */
export function withAsk(dozens: Dozens, ask: Pick<ShopAsk, "lines">): Dozens {
  const back = { ...dozens };
  for (const l of ask.lines) back[goodKey(l)] = Math.max(back[goodKey(l)] ?? 0, Math.floor(l.qty / DOZEN));
  return back;
}
