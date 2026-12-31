import type { Good, GoodsSettings, HomeShop, Move, OwedBill, Paper, ShopPlan, Sides } from "./schemas";

/** Rows for the tests beside this file: a plain one of each, with only what a test is about written over it. */

let made = 0;
export const aMove = (over: Partial<Move> = {}): Move => ({
    id: `m${++made}`, kind: "list", day: "2026-12-01", at: "2026-12-01T09:00:00Z", amount: 0, off: 0, note: null, list_no: made, due_on: null, stage: "done", cartons: 1, carrier: "driver",
    method: null, paid_with: null, count_id: null, was_amount: null, moved_to: null, moved_from: null, voided: false, rev: 1, balance: 0, owed: 0, late: false, returned: false, counted: false, lines: [], ...over,
});

export const SETTINGS: GoodsSettings = { price_percent: 50, big_off: 1000, bulk_dozens: 3, bulk_off: 500, usd_rate: null, usd_at: null, price_rate: null, percent_rate: null, usd_follow: true, usd_costs: true };

export const aGood = (id: string, over: Partial<Good> = {}): Good => ({
    product_id: id, variant_id: null, name: id, short_name: null, variant_name: null, image: null, online: 40_000, cost: 12_000, free: 100, price: null, at_rate: null, keep_online: 0, at_shops: 0, sold_60d: null, ...over,
});

export const aShop = (name: string, over: Partial<HomeShop> = {}): HomeShop => ({
    id: name, name, contact: null, city: "BGD", area: null, phone: null, level: "small", debt_limit: 1_000_000, balance: 0, late: 0, late_since: null, oldest: null,
    last_pay: null, last_list: null, usual_days: null, promise_on: null, promise_amount: null, reminded_on: null, greeted_on: null, points: [],
    trial_pieces: 0, trial_value: 0, trial_since: null, asks: 0, differs_on: null, link: false, link_sent_on: null, plan: null, ...over,
});

/** 4,000,000 in eight steps, waiting for the shop's yes. */
export const aPlan = (over: Partial<ShopPlan> = {}): ShopPlan => ({
    id: "plan", total: 4_000_000, step: 500_000, first_on: "2027-01-07", agreed_on: null, agreed_by: null, still: 4_000_000, late: 0, next_on: "2027-01-07", next_amount: 500_000, paid_on: null, ...over,
});

export const aPaper = (over: Partial<Paper> = {}): Paper => ({
    id: "m", kind: "list", day: "2026-12-30", at: "2026-12-30T09:00:00Z", amount: 440_000, off: 10_000, note: null, voided: false, rev: 1, list_no: 1027, due_on: "2027-01-13", stage: "pack", cartons: 2,
    carrier: "driver", method: null, before: 100_000, paid: 40_000, after: 500_000, closed: null, returned: false, counted: false,
    shop: { id: "s", name: "محل النور", city: "BGD", contact: "أبو علي", phone: "07700000101" },
    lines: [{ product_id: "a", variant_id: null, name: "ويفر", qty: 24, price: 18_750 }], ...over,
});

export const aBill = (id: string, over: Partial<OwedBill> = {}): OwedBill => ({
    id, supplier: id, day: "2026-12-20", currency: "iqd", rate: null, total: 1_000_000, paid: 0, due_on: null, paid_on: null, pieces: 0, ...over,
});

export const someSides = (over: Partial<Sides> = {}): Sides => ({ today: "2026-12-31", rate: 1500, cash: null, debts: [], habits: [], suppliers: [], bills: [], goal: null, ...over });
