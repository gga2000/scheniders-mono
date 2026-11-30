// =====================================================================
// Discount / coupon engine (definitions live in commerce.discounts)
// =====================================================================
// Pure validation + amount calc. The server is the source of truth: it
// re-resolves the code against the PUBLISHED discounts and records the
// resulting `discount_amount` — a client-supplied amount is never trusted.
// Use limits (once per phone, a total cap) need the uses so far, so they are
// checked in the database: the checkout hands `discountRedemption` to
// create_storefront_order, which counts and records the use under the store's
// order lock.
// =====================================================================

import { DISCOUNT_CODE_MAX_LENGTH, DISCOUNT_MAX_USES } from "./types/store-config-v2";
import type { DiscountCode } from "./types/discount-code";

export interface DiscountResult {
  /** The matched code, in its configured casing. */
  code: string;
  /** Discount to subtract from the subtotal (IQD); always 0 < amount ≤ subtotal. */
  amount_iqd: number;
}

/** The key a code's uses are counted under: trimmed and lower-cased, as codes
 *  are case-insensitive (WELCOME10 and welcome10 share their uses). */
export function discountCodeKey(code: string): string {
  return code.trim().toLowerCase();
}

export interface DiscountUsageLimits {
  /** Each customer (by phone) can use the code once. */
  oncePerPhone: boolean;
  /** Uses allowed across all customers; null = no cap. */
  maxUses: number | null;
}

/**
 * The use limits of a code. Once per phone is on unless the merchant turned it
 * off, so a code saved before the switch existed is once per phone too. A cap
 * left empty is no cap; a whole number above DISCOUNT_MAX_USES is held to it
 * (the database refuses a bigger one, which would fail every order); any other
 * cap that is set but unreadable counts as 0 (the code cannot be used) rather
 * than as no cap.
 */
export function discountUsageLimits(d: DiscountCode): DiscountUsageLimits {
  const raw: unknown = d.max_uses;
  let maxUses: number | null = null;
  if (raw !== undefined && raw !== null) {
    if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= DISCOUNT_MAX_USES) {
      maxUses = raw;
    } else if (typeof raw === "number" && Number.isInteger(raw) && raw > DISCOUNT_MAX_USES) {
      maxUses = DISCOUNT_MAX_USES;
    } else {
      maxUses = 0;
    }
  }
  return { oncePerPhone: d.once_per_phone !== false, maxUses };
}

/** What create_storefront_order checks and records for an applied code
 *  (`_order_data.coupon`, migration 20261129211435_coupon_use_limits). A type
 *  alias, not an interface, so it fits the RPC's Json argument. */
export type DiscountRedemption = {
  /** discountCodeKey of the merchant's configured code (the matched
   *  definition), not of what the shopper typed. */
  code_lower: string;
  once_per_phone: boolean;
  max_uses: number | null;
};

export function discountRedemption(d: DiscountCode): DiscountRedemption {
  const limits = discountUsageLimits(d);
  return {
    code_lower: discountCodeKey(d.code),
    once_per_phone: limits.oncePerPhone,
    max_uses: limits.maxUses,
  };
}

/** Whether checkout can take this code at all: create_storefront_order
 *  refuses a code longer than DISCOUNT_CODE_MAX_LENGTH once trimmed. */
export function discountCodeFits(code: string): boolean {
  return discountCodeKey(code).length <= DISCOUNT_CODE_MAX_LENGTH;
}

/** A code customers can use at `now`: enabled, inside its dates, and short
 *  enough for checkout to take. A longer code saved before the editor
 *  limited it is never offered, so the cart says the code is not valid
 *  instead of the checkout failing with a general error. */
export function isDiscountActive(d: DiscountCode, now: number): boolean {
  if (d.enabled === false) return false;
  if (!discountCodeFits(d.code)) return false;
  if (d.starts_iso) {
    const s = Date.parse(d.starts_iso);
    if (!Number.isNaN(s) && now < s) return false;
  }
  if (d.ends_iso) {
    const e = Date.parse(d.ends_iso);
    // A malformed end must not leave a code valid forever (EC21 lesson).
    if (Number.isNaN(e) || now > e) return false;
  }
  return true;
}

/**
 * The store's definition for a typed code, when it exists and is live right
 * now (enabled and inside its dates). Case-insensitive. Minimum subtotal is
 * not checked here: it depends on the cart.
 */
export function findActiveDiscount(
  rawCode: string | null | undefined,
  discounts: DiscountCode[] | null | undefined,
  now: Date = new Date(),
): DiscountCode | null {
  if (!rawCode || !discounts) return null;
  const code = discountCodeKey(rawCode);
  if (!code) return null;
  const d = discounts.find((x) => discountCodeKey(x.code) === code);
  if (!d || !isDiscountActive(d, now.getTime())) return null;
  return d;
}

/**
 * Resolve a coupon code against the store's discounts and return the discount to
 * apply, or null when the code is unknown / inactive / unqualified. Match is
 * case-insensitive; the amount is clamped to `(0, subtotal]`.
 */
export function computeDiscount(
  subtotalIqd: number,
  rawCode: string | null | undefined,
  discounts: DiscountCode[] | null | undefined,
  now: Date = new Date(),
): DiscountResult | null {
  if (!rawCode || !discounts) return null;
  if (!Number.isFinite(subtotalIqd) || subtotalIqd <= 0) return null;
  const d = findActiveDiscount(rawCode, discounts, now);
  if (!d) return null;
  if (typeof d.min_subtotal_iqd === "number" && subtotalIqd < d.min_subtotal_iqd) {
    return null;
  }

  let amount: number;
  if (d.kind === "percent") {
    const pct = Math.max(0, Math.min(100, d.value));
    amount = Math.round((subtotalIqd * pct) / 100);
    if (typeof d.max_discount_iqd === "number" && d.max_discount_iqd >= 0) {
      amount = Math.min(amount, Math.round(d.max_discount_iqd));
    }
  } else {
    amount = Math.round(d.value);
  }

  amount = Math.max(0, Math.min(amount, subtotalIqd));
  if (amount <= 0) return null;
  return { code: d.code, amount_iqd: amount };
}
