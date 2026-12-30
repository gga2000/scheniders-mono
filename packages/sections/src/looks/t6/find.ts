// How a t6 section finds the products it speaks about: the merchant's own
// picks, else the products whose NAME says it, else the shop's first ones.
// Only the first two may be called what the section calls them.

import { searchTokens } from "@scheniders/shared";
import { named } from "../../helpers/named";
import { pickedProducts, type PickSource } from "../../helpers/picked-products";
import type { Product } from "../../types";
import { chooseProducts } from "../t3/shared";

/** What it IS comes first in a name: «سندانة فخار» is a pot, «ريحان بسندانة» is not. */
const starts = (p: Product, words: readonly string[]) => {
  const [first] = searchTokens(p.name);
  return first !== undefined && words.some((w) => searchTokens(w)[0] === first);
};

export interface Found {
  products: Product[];
  /** They really are what the section says; if not, they are just products. */
  sure: boolean;
}

export function findFor(
  ctx: PickSource,
  {
    ids,
    words,
    not = [],
    notFirst = [],
    limit,
    least = 2,
  }: {
    ids: readonly string[];
    words: readonly string[];
    /** Named with one of the words, but something else («مكسرات وگهوة»). */
    not?: readonly string[];
    /** Something else when its name begins with one of these. */
    notFirst?: readonly string[];
    limit: number;
    /** Fewer matches than this is an accident, not a shelf. */
    least?: number;
  },
): Found {
  if (pickedProducts(ids, ctx).length > 0) return { products: chooseProducts(ids, ctx, limit), sure: true };
  const buyable = chooseProducts([], ctx, ctx.products.length);
  const wanted = named(words);
  const other = named(not);
  const hits = buyable.filter((p) => wanted(p.name) && !other(p.name) && !starts(p, notFirst));
  if (hits.length >= least) return { products: hits.slice(0, limit), sure: true };
  return { products: buyable.slice(0, limit), sure: false };
}
