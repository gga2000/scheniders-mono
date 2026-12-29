// What the marks round the knob stand for: a few round sums, from what a
// third of the shop's things cost up to what the dearest one does.

/** Where the marks fall among the prices, from the cheapest to the dearest. */
const PARTS = [0.35, 0.6, 0.85, 1];

const roundUp = (price: number) => {
  const step = price > 500_000 ? 50_000 : price > 100_000 ? 10_000 : price > 20_000 ? 5_000 : 1_000;
  return Math.ceil(price / step) * step;
};

export function budgetsOf(prices: readonly number[]): number[] {
  const rising = prices.filter((p) => p > 0).sort((a, b) => a - b);
  const at = PARTS.map((part) => rising[Math.ceil(rising.length * part) - 1]).filter((p): p is number => p !== undefined);
  return [...new Set(at.map(roundUp))];
}

/** What a sum buys best: the dearest things that are still within it. */
export const within = <P extends { price: number }>(things: readonly P[], sum: number, most: number): P[] =>
  things
    .filter((p) => p.price <= sum)
    .sort((a, b) => b.price - a.price)
    .slice(0, most);
