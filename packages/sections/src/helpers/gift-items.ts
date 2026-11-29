// =====================================================================
// gift-items — a product as the gift pieces show it
// =====================================================================
// The occasion rail and the gift flow are client components; they get each
// product already reduced to what they draw, resolved on the server.
// =====================================================================

import type { GiftOccasionId, LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { isBoxProduct } from "./box";
import { formatPrice } from "./format";
import { cardName } from "./product-name";
import { isBuyable } from "./stock";

export interface GiftItem {
  id: string;
  href: string;
  name: string;
  /** The merchant's short line: what is in it. */
  line: string;
  price: number;
  priceLabel: string;
  image: string | null;
  occasions: GiftOccasionId[];
  soldOut: boolean;
  /** Bought as one of its variants: the gift sheet has no picker, so the
   *  shopper chooses on the product page. */
  soldByVariant: boolean;
}

export function toGiftItem(p: Product, locale: LocaleCode): GiftItem {
  return {
    id: p.id,
    href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
    name: cardName(p),
    line: (p.short_description ?? "").trim(),
    price: p.price,
    priceLabel: formatPrice(p.price, locale),
    image: p.image_url ?? null,
    occasions: p.occasions ?? [],
    soldOut: !isBuyable(p),
    soldByVariant: p.sold_by_variant === true || (p.variants?.length ?? 0) > 0,
  };
}

/** The gifts a store sells: everything visible except the extras and the
 *  build-your-own boxes, in stock first. */
export function giftProducts(products: Product[]): Product[] {
  const list = products.filter((p) => !p.gift_addon && !isBoxProduct(p) && !p.is_archived);
  return [...list.filter(isBuyable), ...list.filter((p) => !isBuyable(p))];
}

/** The extras a shopper can add to a gift: marked by the merchant, in
 *  stock, and bought as they are. An extra sold in sizes or colours, or a
 *  box to fill, needs a choice the sheet has no room for (the checkout
 *  refuses a line without it), so it is left out. */
export function giftExtras(products: Product[]): Product[] {
  return products.filter(
    (p) =>
      p.gift_addon === true &&
      !p.is_archived &&
      !isBoxProduct(p) &&
      p.sold_by_variant !== true &&
      (p.variants?.length ?? 0) === 0 &&
      isBuyable(p),
  );
}
