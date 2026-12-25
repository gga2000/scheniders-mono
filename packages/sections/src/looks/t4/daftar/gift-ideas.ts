/** Products looked at for a gift: enough for ideas, few enough to be quick. */
const POOL = 40;
/** What one more piece is worth against coming closer to the budget. */
const PIECE = 0.06;

export interface GiftIdea<T> {
  items: T[];
  total: number;
}

/** Sets of one to three different products that fit a budget, the fullest
 *  first. An idea shares at most one product with the idea before it. */
export function giftIdeas<T extends { id: string; price: number }>(products: T[], budget: number, most = 6): GiftIdea<T>[] {
  const pool = products.filter((p) => p.price > 0 && p.price <= budget).slice(0, POOL);
  const sets: GiftIdea<T>[] = [];
  const grow = (items: T[], total: number, from: number) => {
    for (let i = from; i < pool.length; i++) {
      const sum = total + pool[i].price;
      if (sum > budget) continue;
      const next = [...items, pool[i]];
      sets.push({ items: next, total: sum });
      if (next.length < 3) grow(next, sum, i + 1);
    }
  };
  grow([], 0, 0);
  const worth = ({ items, total }: GiftIdea<T>) => total / budget + items.length * PIECE;
  sets.sort((a, b) => worth(b) - worth(a));

  const ideas: GiftIdea<T>[] = [];
  let left = sets;
  while (ideas.length < most && left.length > 0) {
    const last = new Set(ideas.at(-1)?.items.map((p) => p.id));
    const next = left.find((set) => set.items.filter((p) => last.has(p.id)).length <= (set.items.length > 1 ? 1 : 0));
    if (!next) break;
    ideas.push(next);
    left = left.filter((set) => set !== next);
  }
  return ideas;
}

/** The slider's ends, in whole thousands: the cheapest product, and what the
 *  three dearest cost together. */
export function budgetRange(prices: number[], step: number): { min: number; max: number } {
  const sorted = [...prices].sort((a, b) => b - a);
  const up = (n: number) => Math.ceil(n / step) * step;
  return { min: up(sorted.at(-1) ?? 0), max: up(sorted.slice(0, 3).reduce((sum, n) => sum + n, 0)) };
}
