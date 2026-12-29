// How much a shopper may have on them. The shop can name the amounts itself;
// left alone, they come from its own prices: three round sums that open about
// a third, two thirds and all of what it sells.

/** What one tag stands for, and how many pieces it opens. */
export interface Amount {
  dinars: number;
  count: number;
}

const MOST = 3;

/** The next sum people really carry: 7,250 is asked for as 8,000, 61,000 as
 *  75,000. */
function roundUp(price: number): number {
  const step = price <= 10_000 ? 1_000 : price <= 50_000 ? 5_000 : price <= 200_000 ? 25_000 : 50_000;
  return Math.ceil(price / step) * step;
}

export function amountsOf(prices: readonly number[], own: readonly number[] = []): Amount[] {
  const sold = prices.filter((p) => p > 0).sort((a, b) => a - b);
  if (sold.length === 0) return [];
  const thirds = [1, 2, 3].map((n) => roundUp(sold[Math.ceil((sold.length * n) / 3) - 1]));
  const sums = own.length > 0 ? own : thirds;
  return [...new Set(sums)]
    .sort((a, b) => a - b)
    .map((dinars) => ({ dinars, count: sold.filter((p) => p <= dinars).length }))
    .filter((a) => a.count > 0)
    .slice(0, MOST);
}

/** What an amount buys, the dearest first: what comes nearest to all of it. */
export const within = <T extends { price: number }>(pieces: readonly T[], dinars: number): T[] =>
  pieces.filter((p) => p.price > 0 && p.price <= dinars).sort((a, b) => b.price - a.price);

/** One shake throws up so many. */
export const HANDFUL = 3;

/** The pieces of one shake; after the last ones the first come again. */
export function handful<T>(pieces: readonly T[], shake: number): T[] {
  if (pieces.length <= HANDFUL) return [...pieces];
  const from = (shake * HANDFUL) % pieces.length;
  return Array.from({ length: HANDFUL }, (_, i) => pieces[(from + i) % pieces.length]);
}
