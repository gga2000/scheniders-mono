// What a shop sells, kind by kind: the parts of a desk. The builder on the home
// page and the row under a product's button both read them.
// Server-safe: no hooks, no "use client".

import { namesAKind } from "@scheniders/shared/category-kind";
import type { ShopShelves } from "../../../_types";
import type { Product } from "../../../types";
import { cardFacts, productHref, shownName, toAddItem, type AddItem } from "../kit";

export interface Kind {
  key: string;
  label: string;
  /** The field a merchant wrote its name in; none for the shop's own. */
  field?: string;
  products: Product[];
}

/** A product that one tap can put in the cart: nothing left to choose. */
export const isReady = (p: Product): boolean => !cardFacts(p).needsChoice;

/** What the browser half needs of a part. */
export interface PartItem extends AddItem {
  title: string;
  href: string;
}
export const toPartItem = (p: Product): PartItem => ({ ...toAddItem(p), title: shownName(p), href: productHref(p) });

/** How many parts the row under a product's button shows at a time. */
export const ROW_SHOWS = 3;

/** A product filed under two kinds («كيمنك» and «شاشات») is one part of the
 *  desk, never counted twice: it stands under the smaller of them. */
export function onceEach(kinds: readonly Kind[]): Kind[] {
  const home = new Map<string, string>();
  for (const { key, products } of [...kinds].sort((a, b) => a.products.length - b.products.length)) {
    for (const p of products) if (!home.has(p.id)) home.set(p.id, key);
  }
  return kinds.map((kind) => ({ ...kind, products: kind.products.filter((p) => home.get(p.id) === kind.key) })).filter((kind) => kind.label !== "" && kind.products.length > 0);
}

export const inCategory = (pool: readonly Product[], id: string, { category_product_ids: members = {} }: ShopShelves): Product[] =>
  pool.filter((p) => p.category_id === id || members[id]?.includes(p.id));

/** The shop's own kinds out of `pool`, in the shop's order. A product filed under
 *  no kind of its own («عروض», «وصل جديد») is one by itself. */
export function shopKinds(pool: readonly Product[], shelves: ShopShelves): Kind[] {
  const kinds = shelves.categories.filter((c) => namesAKind(c.name)).map((c) => ({ key: c.id, label: c.name, products: inCategory(pool, c.id, shelves) }));
  const filed = new Set(kinds.flatMap((kind) => kind.products));
  const loose = pool.filter((p) => !filed.has(p)).map((p) => ({ key: p.id, label: shownName(p), products: [p] }));
  return onceEach([...kinds, ...loose]);
}
