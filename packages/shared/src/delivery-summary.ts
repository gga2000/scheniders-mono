// =====================================================================
// Delivery summary — what to say BEFORE the shopper picks a governorate
// =====================================================================
// `computeDeliveryFee` decides the exact fee once a governorate is known.
// Until then the storefront said "—", which is honest but coy: in Iraq the
// fee is usually flat across governorates, and a shopper who is asked to
// fill in a form before learning the delivery cost is a shopper who leaves.
//
// This answers one question for a given basket: would every governorate
// pay the same delivery fee? It does not read the config's shape to guess —
// it asks `computeDeliveryFee` itself, once per governorate, so whatever the
// summary says is exactly what the checkout will charge. That matters
// because the config's shape and its meaning differ: a governorate with no
// override and no default rate falls back to the legacy flat fee, so "every
// override says 10,000" is NOT "10,000 everywhere".
//
// Nothing here is a guess. "Varies" only appears when the engine really
// prices governorates differently; a delivery time only when the shop set
// one for every governorate, the way every line of the store says it
// (governorateDeliveryHours: the store-wide times, else the rates' times).
// =====================================================================

import {
  FREE_DELIVERY_THRESHOLD_IQD,
  computeDeliveryFee,
  resolveShippingRate,
} from "./delivery";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "./governorates";
import { offerDeliveryFee, type LiveOffers, type OfferCartLine } from "./offer-engine";
import { governorateDeliveryHours, type PromiseSettings } from "./service-promises";
import type { GovernorateShippingConfig } from "./types/store-config-v2";

export interface Range {
  min: number;
  max: number;
}

export interface DeliverySummary {
  /** flat: one fee everywhere · varies: differs by governorate · legacy: no
   *  shipping config, so the platform's flat fallback applies everywhere. */
  kind: "flat" | "varies" | "legacy";
  /** The fee THIS basket would pay, across all governorates. */
  fee: Range;
  /** Free-delivery threshold (IQD) when every governorate's rate agrees on
   *  one; else null. */
  free_threshold_iqd: number | null;
  /** The delivery time, fastest and slowest across governorates, when the
   *  shop set one for every governorate; else null. Promised hours, from
   *  the one rule every delivery line follows (governorateDeliveryHours),
   *  so no line promises sooner than the shipping policy. */
  eta_hours: Range | null;
}

/** The free-delivery threshold the engine applies to a governorate, legacy
 *  fallback included; null when its rate has none. */
function freeThreshold(
  shipping: GovernorateShippingConfig | null | undefined,
  code: GovernorateCode,
): number | null {
  const rate = resolveShippingRate(shipping, code);
  if (!rate) return FREE_DELIVERY_THRESHOLD_IQD;
  const threshold = rate.free_threshold_iqd;
  return typeof threshold === "number" && threshold > 0 ? threshold : null;
}

/** A basket to price delivery for. With `offers`, the shop's delivery
 *  offers (free or cheaper delivery) come off the fee, by the offer engine
 *  the checkout also prices with. */
export interface DeliveryBasket {
  subtotalIqd: number;
  itemCount: number;
  offers?: { live: LiveOffers | null | undefined; lines: readonly OfferCartLine[]; now: Date } | null;
}

/** The fee this basket pays in one governorate: the shipping settings',
 *  then the shop's delivery offers. The one rule the checkout charges by. */
export function basketDeliveryFee(
  settings: PromiseSettings,
  basket: DeliveryBasket,
  governorate: GovernorateCode,
): number {
  const base = computeDeliveryFee(basket.subtotalIqd, basket.itemCount, { shipping: settings?.shipping, governorate });
  if (!basket.offers) return base;
  return offerDeliveryFee(base, basket.offers.live, basket.offers.lines, governorate, basket.offers.now).fee;
}

export function summarizeDelivery(
  settings: PromiseSettings,
  basket: DeliveryBasket,
): DeliverySummary {
  const shipping = settings?.shipping;
  const codes = IRAQ_GOVERNORATES.map((g) => g.code);
  const fees = codes.map((governorate) => basketDeliveryFee(settings, basket, governorate));
  const min = Math.min(...fees);
  const max = Math.max(...fees);

  const thresholds = new Set(codes.map((code) => freeThreshold(shipping, code)));
  const onlyThreshold = thresholds.size === 1 ? [...thresholds][0] : null;

  const etas = codes.map((code) => governorateDeliveryHours(settings, code));
  const eta_hours = etas.every((h): h is number => h !== null)
    ? { min: Math.min(...etas), max: Math.max(...etas) }
    : null;

  const configured = codes.some((code) => resolveShippingRate(shipping, code) !== null);
  return {
    kind: !configured ? "legacy" : min === max ? "flat" : "varies",
    fee: { min, max },
    free_threshold_iqd: onlyThreshold ?? null,
    eta_hours,
  };
}

/** The delivery line of a page that prices a basket: the cart, the
 *  checkout's summary and order button, the product page's order form. */
export type DeliveryQuote =
  /** One fee: the chosen governorate's, or the one every governorate pays
   *  for this basket (0 = free everywhere). The total counts it. */
  | { known: true; fee_iqd: number }
  /** No governorate chosen, and governorates pay differently: the fees this
   *  basket would pay span `range`. The total is before delivery. */
  | { known: false; range: Range };

/**
 * What a page can say about delivery for this basket. Once a governorate is
 * chosen, its fee. Before, the fee only when every governorate would pay it
 * (asked of the engine, governorate by governorate), so «مجاني» means free
 * wherever the shopper lives; else the range, and nothing is guessed.
 */
export function quoteDelivery(
  settings: PromiseSettings,
  basket: DeliveryBasket,
  governorate: GovernorateCode | null | undefined,
): DeliveryQuote {
  if (governorate) {
    return { known: true, fee_iqd: basketDeliveryFee(settings, basket, governorate) };
  }
  const { fee } = summarizeDelivery(settings, basket);
  return fee.min === fee.max ? { known: true, fee_iqd: fee.min } : { known: false, range: fee };
}
