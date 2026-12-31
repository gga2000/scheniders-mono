// =====================================================================
// Preview shops: one full example shop per store look
// =====================================================================
// A merchant choosing a look can open it as a shop and walk around in it:
// home, categories, a product, the cart, the order form. Those shops are
// made of code only. The merchant app writes one file per look (its pages
// from the look, its goods from the example products) and the storefront
// serves it with its real pages at `preview-<look>.<root>`. Nothing of a
// preview shop is in the database, so nothing can be ordered, counted or
// changed in it.
// =====================================================================

import type { I18nString, StoreConfigV2 } from "./types/store-config-v2";

/** No merchant can claim an address that starts with this (tenant-slug). */
export const LOOK_SHOP_SLUG_PREFIX = "preview-";

/** The preview shop's address name: "t2_volt" → "preview-t2-volt". */
export function lookShopSlug(lookId: string): string {
  return `${LOOK_SHOP_SLUG_PREFIX}${lookId.replaceAll("_", "-")}`;
}

export function isLookShopSlug(slug: string): boolean {
  return slug.startsWith(LOOK_SHOP_SLUG_PREFIX);
}

/** A merchant's own shop in a look they are trying on: "try-<shop>". */
const TRIED_SHOP_SLUG_PREFIX = "try-";

/**
 * Where a merchant sees their own shop in a look before it is theirs. An
 * address of its own, so the key that opens it, the cart filled there and the
 * page itself never mix with the shop their customers visit. It opens only
 * with that key (a preview token in a cookie); without one it leads to the
 * shop as it is. No merchant can claim an address that starts with it.
 */
export function triedShopSlug(shopSlug: string): string {
  return `${TRIED_SHOP_SLUG_PREFIX}${shopSlug}`;
}

/** The shop behind a "try-" address, or null for any other address. */
export function shopOfTriedSlug(slug: string): string | null {
  return slug.startsWith(TRIED_SHOP_SLUG_PREFIX) ? slug.slice(TRIED_SHOP_SLUG_PREFIX.length) || null : null;
}

const PAGE_SHOWN = "look_shop_page";

/** What a preview shop, or a shop trying a look on, says to the merchant app
 *  around its frame when a page of it shows: that app cannot see inside. */
export const lookShopPageShown = (path: string) => ({ type: PAGE_SHOWN, path });

/** The page such a message names, or null for any other message. */
export function pageShownIn(message: unknown): string | null {
  if (typeof message !== "object" || message === null || !("type" in message) || message.type !== PAGE_SHOWN) return null;
  return "path" in message && typeof message.path === "string" ? message.path : null;
}

/** One example product by the set it comes from: "t2_volt/volt-phone", or
 *  "fashion/fashion-1" for a trade's own four. */
export type LookShopGood = `${string}/${string}`;

export interface LookShopCategory {
  slug: string;
  name_ar: string;
  name_en: string;
  goods: LookShopGood[];
}

/** What the merchant app writes for one look and the storefront serves. */
export interface LookShopFile {
  look_id: string;
  /** The look's own name, for the line over the shop. */
  look_name_i18n: I18nString;
  /** The name over the shop's door. */
  shop_name: string;
  categories: LookShopCategory[];
  /** The shop gave each category a photo: its first product's. */
  category_photos?: true;
  /** A booking shop's services: how long each one takes, in minutes. */
  minutes?: Record<LookShopGood, number>;
  /** Its look was drawn for one shop and is offered to nobody: the line over
   *  the shop, with its way to choose the look, is left out. */
  own_shop?: true;
  config: StoreConfigV2;
}
