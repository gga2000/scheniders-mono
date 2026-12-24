// =====================================================================
// adopt-price — take the server's price for a line, quantity breaks included
// =====================================================================
// The page can hold a price or a quantity break the merchant has since
// changed. The server answers with the unit price it charges at that
// quantity; storing it beside the old ladder let the stale break win again
// on the next tap, so the order was refused for ever.
// =====================================================================

import type { PriceTier } from "@scheniders/shared";

export interface PriceLadder {
  base: number;
  tiers: readonly PriceTier[] | null | undefined;
}

/** The ladder corrected so that `quantity` resolves to `unitPrice`
 *  (resolveTierPrice). Where a break applied at that quantity it is the
 *  break that was stale; otherwise the base price was. */
export function adoptUnitPrice(ladder: PriceLadder, quantity: number, unitPrice: number): PriceLadder {
  const tiers = ladder.tiers ?? [];
  // The break resolveTierPrice picks: the highest start that covers this many.
  const applied = tiers
    .filter((t) => t.price >= 0 && quantity >= t.min_quantity && (t.max_quantity == null || quantity <= t.max_quantity))
    .reduce<PriceTier | null>((best, t) => (!best || t.min_quantity > best.min_quantity ? t : best), null);
  if (!applied) return { base: unitPrice, tiers: ladder.tiers };
  return {
    // A break only ever lowers the price, so the base is at least the new one.
    base: Math.max(ladder.base, unitPrice),
    tiers: tiers.map((t) => (t === applied ? { ...t, price: unitPrice } : t)),
  };
}
