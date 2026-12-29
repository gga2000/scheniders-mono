import { priceOrderLines, type PriceTier } from "@scheniders/shared";

/** What a line's price is made of. */
export interface PricedLine {
  product_id: string;
  /** One piece, before a quantity price. */
  base: number;
  tiers: PriceTier[];
  /** What wrapping one piece costs; 0 for a line that is not wrapped. */
  wrap: number;
}

/** One piece of each line at these quantities, by the checkout's own rule. For the page as much as for the server: the shopper changes how many there. */
export function linePrices(lines: readonly PricedLine[], quantities: readonly number[]): number[] {
  const goods = priceOrderLines(
    lines.map(({ product_id, base, tiers }, i) => ({ productId: product_id, basePrice: base, quantity: quantities[i], shownPrice: base, tiers })),
    null,
  );
  return goods.map((price, i) => price + lines[i].wrap);
}
