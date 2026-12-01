// =====================================================================
// Delivery fee — single source of truth (EC2)
// =====================================================================
// The storefront cart, checkout order-summary, checkout CTA total, AND the
// server order pipeline must all agree on the delivery fee. Before this was
// centralised the constant lived inline in three sections with DRIFTED
// thresholds (cart/checkout-form: 75k, order-summary: 50k), so a 60k cart
// showed free delivery on one screen and a 5k fee on another — and the server
// recorded delivery_fee=0 regardless, so the courier collected an amount the
// order never recorded (a COD reconciliation gap).
//
// Iraq COD model: a flat fee waived at a free-delivery threshold, OR — when the
// merchant configures one — a per-governorate rate engine. `deliveryCharge`
// is the ONLY place that decides what a governorate pays, and
// `computeDeliveryFee` applies it to a basket, so the storefront display, the
// shipping policy, the server record and the courier amount always agree.
// Before the shopper's governorate is known, a page says what `quoteDelivery`
// (delivery-summary) says: a fee "without a governorate" is the default
// rate's, which is not what every governorate pays.
// =====================================================================

import type {
  GovernorateShippingConfig,
  GovernorateShippingRate,
} from "./types/store-config-v2";
import type { GovernorateCode } from "./governorates";

/** Subtotal (IQD) at/above which delivery is free (legacy flat fallback). */
export const FREE_DELIVERY_THRESHOLD_IQD = 75_000;

/** Flat delivery fee (IQD) below the free-delivery threshold (legacy fallback). */
export const FLAT_DELIVERY_FEE_IQD = 5_000;

/** Pick the rate for a governorate: its override, else the default_rate, else null. */
export function resolveShippingRate(
  shipping: GovernorateShippingConfig | undefined | null,
  governorate?: GovernorateCode | null,
): GovernorateShippingRate | null {
  if (!shipping) return null;
  const override = governorate ? shipping.rates?.[governorate] : undefined;
  return override ?? shipping.default_rate ?? null;
}

/** What delivery costs in one governorate, as the shipping policy states it. */
export interface DeliveryCharge {
  /** Whole IQD; 0 = free. */
  fee_iqd: number;
  /** Items total (whole IQD) from which delivery is free here; null = never. */
  free_from_iqd: number | null;
}

/**
 * The charge in one governorate: its own rate, else the default rate, else
 * the platform's flat fee, free from the platform's threshold. A threshold
 * is rounded up to the dinar, so «free from 75,000» holds for every basket
 * the policy names; a free governorate has none.
 */
export function deliveryCharge(
  shipping: GovernorateShippingConfig | undefined | null,
  governorate?: GovernorateCode | null,
): DeliveryCharge {
  const rate = resolveShippingRate(shipping, governorate);
  if (!rate) return { fee_iqd: FLAT_DELIVERY_FEE_IQD, free_from_iqd: FREE_DELIVERY_THRESHOLD_IQD };
  const rounded = Math.round(rate.fee_iqd);
  const fee = Number.isFinite(rounded) && rounded > 0 ? rounded : 0;
  const threshold = rate.free_threshold_iqd;
  const freeFrom =
    fee > 0 && typeof threshold === "number" && Number.isFinite(threshold) && threshold > 0 ? Math.ceil(threshold) : null;
  return { fee_iqd: fee, free_from_iqd: freeFrom };
}

/**
 * The delivery fee for a cart, in IQD: the governorate's charge
 * (deliveryCharge), nothing from its threshold up. Free for an empty cart or
 * a non-positive/non-finite subtotal. One source of truth: shown == recorded
 * == collected.
 */
export function computeDeliveryFee(
  subtotalIqd: number,
  itemCount: number,
  opts: { shipping?: GovernorateShippingConfig | null; governorate?: GovernorateCode | null } = {},
): number {
  if (!Number.isFinite(itemCount) || itemCount <= 0) return 0;
  if (!Number.isFinite(subtotalIqd) || subtotalIqd <= 0) return 0;
  const charge = deliveryCharge(opts.shipping, opts.governorate);
  return charge.free_from_iqd !== null && subtotalIqd >= charge.free_from_iqd ? 0 : charge.fee_iqd;
}
