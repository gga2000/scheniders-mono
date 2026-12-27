// The one product a place has room for: the first of the merchant's picks
// that is still in the shop, else one whose own name says it belongs there.

import type { PickSource } from "../../helpers/picked-products";
import { unitsLeft } from "../../helpers/stock";
import { slim, type SlimProduct } from "../t3/shared";
import { findFor } from "../t6/find";

export function oneFor(ctx: PickSource, ids: readonly string[], words: readonly string[], not: readonly string[] = []): SlimProduct | null {
  const { products, sure } = findFor(ctx, { ids, words, not, limit: 6, least: 1 });
  const one = sure ? (products.find((p) => unitsLeft(p) > 0) ?? products[0]) : undefined;
  return one ? slim(one) : null;
}
