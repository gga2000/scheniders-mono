// The parts of a store that help a shopper find a product, ask about it and
// order it more easily: the ads shelf, the products seen lately, more products
// under a product, the empty search that takes a request, the questions on the
// product page, one basket for several people, and the last order again.

import { normalizeIraqiMobile } from "./phone";
import type { StoreCommerceConfig } from "./types/store-config-v2";

/** Most products a merchant can pin to the ads shelf by hand. */
export const MAX_PINNED_AD_PRODUCTS = 8;

export interface FindingSettings {
  adsShelf: boolean;
  pinnedAdProducts: string[];
  seenLately: boolean;
  moreProducts: boolean;
  wishes: boolean;
  questions: boolean;
  groupBasket: boolean;
  reorder: boolean;
}

/**
 * What the store does. Those that work without the merchant are
 * on until switched off. Questions wait for somebody to answer them, so they
 * are off until the merchant says so. A one-product store has nothing else to
 * send its shoppers to.
 */
export function findingSettings(commerce: StoreCommerceConfig | null | undefined): FindingSettings {
  const f = commerce?.finding;
  const pinned = Array.isArray(f?.ads_products) ? f.ads_products : [];
  return {
    adsShelf: f?.ads_shelf !== false,
    pinnedAdProducts: [...new Set(pinned.filter((id) => typeof id === "string"))].slice(0, MAX_PINNED_AD_PRODUCTS),
    seenLately: f?.seen_lately !== false,
    moreProducts: f?.more_products !== false && !commerce?.single_product_id,
    wishes: f?.wishes !== false,
    questions: f?.questions === true,
    groupBasket: f?.group_basket !== false,
    reorder: f?.reorder !== false,
  };
}

/** Cookie on the shopper's own phone: the product ids it opened, newest first. */
export const SEEN_COOKIE = "fm_seen";
export const SEEN_COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
/** One more than a shelf shows, so the product being looked at can drop out. */
const SEEN_KEPT = 7;
export const SEEN_SHOWN = 6;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The ids in the cookie. It is visitor-controlled: anything that is not a
 *  product id is dropped. */
export function parseSeen(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(".").filter((id) => UUID.test(id)))].slice(0, SEEN_KEPT);
}

/** The cookie after opening `productId`. */
export function withSeen(raw: string | null | undefined, productId: string): string {
  if (!UUID.test(productId)) return parseSeen(raw).join(".");
  return [productId, ...parseSeen(raw).filter((id) => id !== productId)].slice(0, SEEN_KEPT).join(".");
}

/** Ten digits or more (Latin, Arabic or Persian), with the spaces, dashes and
 *  brackets a person types inside a phone number. */
const PHONE_LIKE = /[+]?[0-9٠-٩۰-۹](?:[\s\-().]*[0-9٠-٩۰-۹]){9,}/g;

/**
 * A question is shown to every visitor, so a phone number typed inside it is
 * taken out. The first Iraqi mobile is returned, for the shop to answer on.
 */
export function takePhonesOut(text: string): { text: string; phone: string | null } {
  let phone: string | null = null;
  const clean = text.replace(PHONE_LIKE, (match) => {
    phone ??= normalizeIraqiMobile(match);
    return " ";
  });
  return { text: clean.replace(/[^\S\n]+/g, " ").trim(), phone };
}
