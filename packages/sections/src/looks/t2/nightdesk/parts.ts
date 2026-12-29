// What the browser half needs of a part of the desk. The builder on the home
// page and the row under a product's button both use it.
// Server-safe: no hooks, no "use client".

import type { Product } from "../../../types";
import { cardFacts, productHref, shownName, toAddItem, type AddItem } from "../kit";

/** A product that one tap can put in the cart: nothing left to choose. */
export const isReady = (p: Product): boolean => !cardFacts(p).needsChoice;

export interface PartItem extends AddItem {
  title: string;
  href: string;
}
export const toPartItem = (p: Product): PartItem => ({ ...toAddItem(p), title: shownName(p), href: productHref(p) });

/** How many parts the row under a product's button shows at a time. */
export const ROW_SHOWS = 3;
