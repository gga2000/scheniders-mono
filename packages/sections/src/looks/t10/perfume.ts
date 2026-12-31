// What a card, a tile or the opening show says about one perfume, and where
// a tall room photo lies inside a card. Plain data: the browser half of the
// wall reads it as well.

import type { LocaleCode } from "@scheniders/shared";
import { discountPercent, formatPriceParts } from "../../helpers/format";
import { displayNameOf } from "../../pdp_express/identity-label";
import type { Product } from "../../types";
import { productHref } from "../t3/shared";

const NEW_FOR_MS = 30 * 24 * 60 * 60 * 1000;
/** Put in the shop within the last thirty days. */
export const cameLately = (product: Pick<Product, "created_at">, now = Date.now()) => product.created_at != null && now - new Date(product.created_at).getTime() < NEW_FOR_MS;

export interface Perfume {
  id: string;
  href: string;
  name: string;
  price: string;
  currency: string;
  /** The price before the discount, and the discount in percent. */
  was: string | null;
  percent: number | null;
  isNew: boolean;
  /** 1 is the shop's most ordered. */
  rank: number | null;
  gender: Product["gender"];
}

export function perfumeOf(product: Product, locale: LocaleCode): Perfume {
  const percent = discountPercent(product.price, product.compare_at_price);
  const now = formatPriceParts(product.price, locale);
  return {
    id: product.id,
    href: productHref(product),
    name: displayNameOf(product),
    price: now.amount,
    currency: now.currency,
    was: percent !== null && product.compare_at_price ? formatPriceParts(product.compare_at_price, locale).amount : null,
    percent,
    isNew: cameLately(product),
    rank: product.bestseller_rank ?? null,
    gender: product.gender ?? null,
  };
}

/** The most ordered first, by the shop's own count; the rest keep their place. */
export function byRank<P extends Pick<Product, "bestseller_rank">>(products: readonly P[]): P[] {
  const ranked = products.filter((p) => p.bestseller_rank != null).sort((a, b) => (a.bestseller_rank ?? 0) - (b.bestseller_rank ?? 0));
  return [...ranked, ...products.filter((p) => p.bestseller_rank == null)];
}

/** The tall photos are 9 wide and 16 high. */
const TALL = 16 / 9;

export interface Crop {
  width: number;
  left: number;
  top: number;
}

/** Where a room photo lies in a card `w` by `h` (on the 390 wide page): as
 *  wide as the card times `zoom`, never shorter than the card, and held so
 *  the notes at the bottle's foot end `foot` above the card's own foot. */
export function cropTo(ends: number, w: number, h: number, foot: number, zoom = 1): Crop {
  let width = w * zoom;
  let height = width * TALL;
  if (height < h * 1.05) {
    height = h * 1.12;
    width = height / TALL;
  }
  const top = Math.max(0, Math.min(height - h, ends * height - (h - foot)));
  return { width, left: (width - w) / 2, top };
}

/** The same, around a point of the photo `at` of its height down, which
 *  stands `stand` of the card's height down. */
export function cropAround(at: number, w: number, h: number, stand: number, zoom: number): Crop {
  const width = w * zoom;
  const height = width * TALL;
  return { width, left: (width - w) / 2, top: Math.max(0, Math.min(height - h, at * height - h * stand)) };
}
