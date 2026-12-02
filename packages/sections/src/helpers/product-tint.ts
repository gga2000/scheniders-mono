// =====================================================================
// product-tint — the soft colour a product sits on
// =====================================================================
// The Beauty template floats each product on its own colour: the cards,
// the hero colour field and the product page stage. A merchant picks a
// product's colour through an enum attribute keyed `tint` (one of the
// named tints below); a product without one gets a tint chosen from its id,
// the same every time, so a grid still reads varied and nothing shifts
// between visits. The tints are backgrounds only: the ink sits on all of
// them at 4.5:1 or better (checked in a test), and the store's one accent
// colour stays the only colour that asks for a tap.
// =====================================================================

import type { ResolvedProductAttribute } from "@scheniders/shared";

export const PRODUCT_TINTS = {
  peach: "#fad9c3",
  blush: "#f7d0d8",
  sage: "#d6e6cf",
  sky: "#d2e3f3",
  butter: "#f6e7a6",
  clay: "#efc9bc",
} as const;

export type ProductTintName = keyof typeof PRODUCT_TINTS;

const NAMES = Object.keys(PRODUCT_TINTS) as ProductTintName[];

/** The attribute key a merchant sets a product's tint with. */
export const TINT_ATTRIBUTE_KEY = "tint";

function isTintName(v: string): v is ProductTintName {
  return v in PRODUCT_TINTS;
}

/** A stable small hash: the same id always lands on the same tint. */
function hashIndex(id: string, size: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % size;
}

export function productTintName(product: {
  id: string;
  attributes?: readonly ResolvedProductAttribute[];
}): ProductTintName {
  const chosen = product.attributes?.find((a) => a.def.key === TINT_ATTRIBUTE_KEY);
  if (chosen?.kind === "enum" && isTintName(chosen.value)) return chosen.value;
  return NAMES[hashIndex(product.id, NAMES.length)];
}

export function productTint(product: {
  id: string;
  attributes?: readonly ResolvedProductAttribute[];
}): string {
  return PRODUCT_TINTS[productTintName(product)];
}

/** The same palette for things that are not products (need tiles). */
export function tintFor(key: string, named?: string | null): string {
  if (named && isTintName(named)) return PRODUCT_TINTS[named];
  return PRODUCT_TINTS[NAMES[hashIndex(key, NAMES.length)]];
}
