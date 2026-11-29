// =====================================================================
// Boxes — a product the shopper fills piece by piece (Menu template)
// =====================================================================
// A box is bought only full, through the box builder on the home page:
// the checkout refuses a box line without its pieces. Every other place
// that sells a product (a card's quick add, the product page's button)
// sends a box to the builder, with that box chosen, instead of adding it
// empty.
// =====================================================================

import { MAX_BOX_SLOTS } from "@scheniders/shared";
import type { Product } from "../types";

/** The id the box builder's section carries, for a link down to it. */
export const BOX_BUILDER_ANCHOR = "box-builder";

/** The query key that tells the builder which box to open on. */
export const BOX_QUERY_KEY = "box";

/** True for a product the merchant sells as a box of pieces. */
export function isBoxProduct(p: Pick<Product, "box_slots" | "box_category_id">): boolean {
  return (
    typeof p.box_slots === "number" && p.box_slots >= 1 && p.box_slots <= MAX_BOX_SLOTS && !!p.box_category_id
  );
}

/** The home page's builder with this box already chosen (a store path). */
export function boxBuilderPath(boxId: string): string {
  return `/?${BOX_QUERY_KEY}=${encodeURIComponent(boxId)}#${BOX_BUILDER_ANCHOR}`;
}
