// The coupon-code shape, kept apart from store-config-v2 on purpose: that file
// is imported by every storefront component (resolveI18n), and a zod schema in
// it put the whole zod library (about 33 KB gzipped) in the JavaScript that
// loads before the order form is ready. Only code that really parses a code
// should import this file.
import { z } from "zod";
import { DISCOUNT_CODE_MAX_LENGTH, DISCOUNT_MAX_USES } from "./store-config-v2";

/**
 * A coupon / discount code as the store config holds it. The uses are counted
 * in the database (coupon_redemptions, checked by create_storefront_order).
 * Both limit fields are optional so a code saved before they existed parses
 * unchanged and gets the defaults.
 */
export const discountCodeSchema = z.object({
  /** Case-insensitive code the customer enters. At most
   *  DISCOUNT_CODE_MAX_LENGTH characters once trimmed, as checkout takes no
   *  longer one. A longer code saved before this limit still loads (the
   *  store config is never parsed through this schema); the engine treats it
   *  as not live (findActiveDiscount) and the editor says to shorten it. */
  code: z.string().trim().max(DISCOUNT_CODE_MAX_LENGTH),
  kind: z.enum(["percent", "fixed"]),
  /** percent: 0–100; fixed: IQD off. */
  value: z.number(),
  /** Minimum cart subtotal (IQD) to qualify. */
  min_subtotal_iqd: z.number().optional(),
  /** Cap (IQD) for a percent discount. */
  max_discount_iqd: z.number().optional(),
  /** Active window (UTC ISO). */
  starts_iso: z.string().optional(),
  ends_iso: z.string().optional(),
  /** Default true. */
  enabled: z.boolean().optional(),
  /** Each customer (by phone) can use the code once. Missing = on: every
   *  code is once per phone unless the merchant turns it off. */
  once_per_phone: z.boolean().optional(),
  /** Most uses across all customers. Missing = no cap. An order that ends
   *  cancelled or rejected before delivery gives its use back. At most
   *  DISCOUNT_MAX_USES. */
  max_uses: z.number().int().min(0).max(DISCOUNT_MAX_USES).optional(),
});

export type DiscountCode = z.infer<typeof discountCodeSchema>;
