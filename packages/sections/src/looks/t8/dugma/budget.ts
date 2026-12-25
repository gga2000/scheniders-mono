// Which notes the shopper is offered, and what each of them buys.

/** Round sums a shopper has in mind, smallest first. */
const LADDER = [5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000] as const;
const NOTES = 3;

/** Three sums that fit the shop's prices: the first already buys something,
 *  and the ones after it buy more. */
export function sumsFor(prices: readonly number[]): number[] {
  const cheapest = Math.min(...prices);
  const from = Math.max(0, LADDER.findIndex((sum) => sum >= cheapest));
  return LADDER.slice(Math.min(from, LADDER.length - NOTES)).slice(0, NOTES);
}

/** What a sum buys, the dearest first: nobody with 50 is looking for 5. */
export function within<T extends { price: number }>(products: readonly T[], sum: number, limit: number): T[] {
  return products
    .filter((p) => p.price > 0 && p.price <= sum)
    .sort((a, b) => b.price - a.price)
    .slice(0, limit);
}
