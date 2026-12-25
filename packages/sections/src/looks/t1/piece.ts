// One product as the five looks add it to the bag: its real choices, resolved
// on the server from the shop's own variants. Pure.

import { productAxes } from "../../helpers/variant-axes";
import { toKidsItem, type KidsItem } from "../../helpers/kids-items";
import type { Product } from "../../types";

export interface Piece extends KidsItem {
  /** Empty for a product saved without a photo. */
  image: string;
  /** Sizes that can be bought, for the line beside the piece. */
  sizes: string[];
  /** Swatch per colour name, for the picker. */
  hexes: Record<string, string>;
  /** Its variants did not come with the listing: chosen on its own page. */
  onPage: boolean;
}

/** Any product as a piece, a sold-out one too (`soldOut` says so). */
export function asPiece(p: Product): Piece {
  const item = toKidsItem(p);
  const onPage = p.sold_by_variant === true && item.variants.length === 0;
  const { colour, size } = productAxes(p);
  return {
    ...item,
    // Without its variants the listing still says which values are left.
    soldOut: onPage ? ((size ?? colour)?.values.every((v) => !v.available) ?? false) : item.soldOut,
    image: p.image_url ?? "",
    sizes: (size?.values ?? []).filter((s) => s.available).map((s) => s.label),
    hexes: Object.fromEntries((colour?.values ?? []).map((c) => [c.label, c.hex])),
    onPage,
  };
}

/** Only a piece that can be bought today: not a box, not a sold-out one. */
export function toPiece(p: Product): Piece | null {
  if (p.is_archived || p.box_slots) return null;
  const piece = asPiece(p);
  return piece.soldOut ? null : piece;
}
