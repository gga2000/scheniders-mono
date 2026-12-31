import type { ShopAsk, ShopGood, ShopList, ShopMove, ShopPageData, ShopPlan } from "@/lib/shop-link/page-data";

// A wholesale shop's page for tests. Test-only: nothing in the app imports this file.

/** A made-up id that ends in `n`. */
export const idOf = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const aGood = (n: number, over: Partial<ShopGood> = {}): ShopGood => ({
  product_id: idOf(n), variant_id: null, name: `عطر ${n}`, image: null, price: 10_000, bulk_price: 9_000, dozens: 99, in_stock: true, had: false, fresh: false, ...over,
});

export const aMove = (n: number, over: Partial<ShopMove> = {}): ShopMove => ({
  id: idOf(n), kind: "list", day: "2026-12-30", amount: 120_000, adds: 120_000, balance: 120_000, list_no: n, method: null, lines: [], ...over,
});

export const aList = (n: number, over: Partial<ShopList> = {}): ShopList => ({
  id: idOf(n), kind: "list", list_no: n, day: "2026-12-30", amount: 120_000, off: 0, stage: "road", cartons: 2, note: null,
  lines: [{ name: "عطر 1", image: null, qty: 12, price: 10_000 }], cut: [], ...over,
});

export const anAsk = (n: number, over: Partial<ShopAsk> = {}): ShopAsk => ({
  id: idOf(n), day: "2026-12-31", waiting: true, note: null, lines: [{ product_id: idOf(1), variant_id: null, name: "عطر 1", image: null, qty: 24, price: 10_000 }], ...over,
});

/** 4,000,000 in eight steps, the first in a week; nobody said yes yet. */
export const aPlan = (over: Partial<ShopPlan> = {}): ShopPlan => ({
  id: idOf(900), total: 4_000_000, step: 500_000, first_on: "2027-01-07", agreed_on: null, still: 4_000_000, late: 0, next_on: "2027-01-07", next_amount: 500_000, ...over,
});

export const aPage = (over: Partial<ShopPageData> = {}): ShopPageData => ({
  today: "2026-12-31", shop: { name: "محل النور", contact: null }, balance: 120_000, settled: null, differs: false,
  moves: [aMove(1)], lists: [], asks: [], plan: null, shut: null, trial: [], bulk_dozens: 5, goods: [aGood(1), aGood(2)], ...over,
});
