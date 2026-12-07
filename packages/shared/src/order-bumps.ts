// =====================================================================
// Order bumps
// =====================================================================
// A merchant attaches add-on offers to a product ("add a 5ml sample, 15%
// off"). Accepting one adds a SECOND line to the order at a discounted
// price, so — exactly like quantity tiers — the storefront and the
// checkout server must derive that price the same way or the server's
// price check rejects every bumped order.
//
// The discount is only honoured when the parent product is actually in the
// same order. Otherwise the bump price would be a coupon anyone could claim
// by posting the bump product on its own.
// =====================================================================

export interface OrderBumpOffer {
  /** The row id (product_order_bumps.id), kept across product saves. */
  id?: string;
  /** The product this bump is attached to. */
  product_id: string;
  /** The product being offered. */
  bump_product_id: string;
  discount_percentage: number;
  /** A whole-dinar price the merchant chose. Wins over the percentage;
   *  null/absent keeps the percentage. Never above the product's price. */
  fixed_price?: number | null;
  headline?: string | null;
  description?: string | null;
  is_active?: boolean | null;
  display_order?: number | null;
}

/** Round to whole IQD — the currency has no minor unit. */
function toIqd(value: number): number {
  return Math.round(value);
}

export function applyBumpDiscount(basePrice: number, discountPercentage: number): number {
  const pct = Math.min(100, Math.max(0, Number(discountPercentage) || 0));
  return toIqd(basePrice * (1 - pct / 100));
}

/** What one unit of the add-on costs the shopper under this bump: the
 *  merchant's fixed price (never above the product's own price), else the
 *  percentage off. */
export function bumpPrice(basePrice: number, bump: Pick<OrderBumpOffer, "discount_percentage" | "fixed_price">): number {
  const fixed = Number(bump.fixed_price);
  if (bump.fixed_price != null && Number.isFinite(fixed) && fixed > 0) {
    return Math.min(toIqd(fixed), toIqd(basePrice));
  }
  return applyBumpDiscount(basePrice, bump.discount_percentage);
}

/**
 * The bump a line may be priced at, with its price, or `null` when this
 * product is not a legitimately-offered bump for anything else in the order.
 * When two parents bump the same product, the cheaper price for the shopper
 * wins.
 */
export function resolveBump(
  bumps: readonly OrderBumpOffer[] | null | undefined,
  parentProductIds: readonly string[],
  bumpProductId: string,
  basePrice: number,
): { price: number; bump: OrderBumpOffer } | null {
  if (!bumps?.length) return null;
  const parents = new Set(parentProductIds);

  let best: { price: number; bump: OrderBumpOffer } | null = null;
  for (const bump of bumps) {
    if (bump.is_active === false) continue;
    if (bump.bump_product_id !== bumpProductId) continue;
    // A product cannot be its own add-on (the table CHECKs this too); a row
    // that slipped through must not turn into a discount on the parent.
    if (bump.product_id === bump.bump_product_id) continue;
    if (!parents.has(bump.product_id)) continue;
    const price = bumpPrice(basePrice, bump);
    if (best === null || price < best.price) best = { price, bump };
  }
  return best;
}

/**
 * The price a bump line should carry, or `null` when this product is not a
 * legitimately-offered bump for anything else in the order.
 *
 * `parentProductIds` is what the shopper is actually buying. A bump only
 * discounts when its parent is present, which is what stops the discounted
 * price being claimable on its own.
 */
export function resolveBumpPrice(
  bumps: readonly OrderBumpOffer[] | null | undefined,
  parentProductIds: readonly string[],
  bumpProductId: string,
  basePrice: number,
): number | null {
  return resolveBump(bumps, parentProductIds, bumpProductId, basePrice)?.price ?? null;
}

/** The active bumps a product offers, in the merchant's display order. */
export function offersForProduct(
  bumps: readonly OrderBumpOffer[] | null | undefined,
  productId: string,
): OrderBumpOffer[] {
  if (!bumps?.length) return [];
  return bumps
    .filter((b) => b.product_id === productId && b.is_active !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
}
