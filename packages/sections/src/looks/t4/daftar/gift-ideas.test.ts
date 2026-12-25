import { describe, expect, it } from "vitest";
import { budgetRange, giftIdeas } from "./gift-ideas";

const shop = [3000, 7500, 9000, 12000, 14000, 21000, 28000, 32000].map((price, i) => ({ id: `p${i}`, price }));
const ids = (idea?: { items: { id: string }[] }) => idea?.items.map((p) => p.id) ?? [];

describe("gift ideas for a budget", () => {
  it("never passes the budget and adds up", () => {
    for (const budget of [3000, 10000, 25000, 50000, 90000]) {
      const ideas = giftIdeas(shop, budget);
      expect(ideas.length).toBeGreaterThan(0);
      for (const { items, total } of ideas) {
        expect(total).toBeLessThanOrEqual(budget);
        expect(total).toBe(items.reduce((sum, p) => sum + p.price, 0));
        expect(new Set(items.map((p) => p.id)).size).toBe(items.length);
      }
    }
  });
  it("fills a budget with a few pieces", () => {
    const [first] = giftIdeas(shop, 25000);
    expect(first.items.length).toBeGreaterThan(1);
    expect(first.total).toBeGreaterThanOrEqual(23000);
  });
  it("brings something else each time", () => {
    const ideas = giftIdeas(shop, 40000);
    ideas.slice(1).forEach((idea, i) => {
      expect(ids(idea).filter((id) => ids(ideas[i]).includes(id)).length).toBeLessThanOrEqual(1);
    });
  });
  it("has nothing to offer under the cheapest price", () => {
    expect(giftIdeas(shop, 2000)).toEqual([]);
    expect(giftIdeas([], 25000)).toEqual([]);
  });
});

describe("the slider", () => {
  it("runs from the cheapest thing to the three dearest", () => {
    expect(budgetRange([2500, 7500, 9000, 12000], 1000)).toEqual({ min: 3000, max: 29000 });
  });
});
