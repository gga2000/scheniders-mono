import { describe, expect, it } from "vitest";
import type { DeskShop } from "@/lib/subscription-desk";
import { daysAgo, lastSeen, orderLines, ownerLine, setupLine, shopFacts, storeLine } from "./shop-facts";

/*
 * What the subscription card says of a shop beside its money: how far the
 * setup got, when anyone last signed in, what a locked store may still sell,
 * and where the calls stand. A gap is said out loud, never left blank.
 */
const NOW = new Date("2026-12-14T12:00:00Z");

const shop = (extra: Partial<DeskShop> = {}): DeskShop => ({
  id: "t1",
  code: "100200",
  name: "Shop",
  slug: "shop",
  plan: "growth",
  city: "Baghdad",
  phone: "07701234567",
  email: null,
  logo_url: null,
  state: "trial_unpaid",
  due_at: null,
  trial_ends_at: null,
  renews_at: null,
  auto_renew: true,
  pending_plan: null,
  plan_price_iqd: 25_000,
  wallet_iqd: 0,
  short_iqd: 25_000,
  lock_since: "2026-12-10T12:00:00Z",
  paying_since: null,
  paid_now: false,
  created_at: "2026-12-03T12:00:00Z",
  orders_30d: 0,
  fees_30d: 0,
  order_sparkline: [],
  last_order_at: null,
  orders_total: 0,
  products: 0,
  team_members: 1,
  prime_linked: false,
  lock_orders_left: 50,
  last_seen_at: null,
  owner_admin_id: null,
  last_call: null,
  owner_name: null,
  ...extra,
});

describe("what the subscription card says of a shop", () => {
  it("counts days as staff say them", () => {
    expect(daysAgo("2026-12-14T09:00:00Z", NOW)).toBe("today");
    expect(daysAgo("2026-12-13T09:00:00Z", NOW)).toBe("yesterday");
    expect(daysAgo("2026-11-28T09:00:00Z", NOW)).toBe("16 days ago");
  });

  it("marks a shop with no products, and counts its people", () => {
    expect(setupLine(shop())).toEqual({ products: { text: "No products yet", tone: "amber" }, people: "1 person" });
    expect(setupLine(shop({ products: 6, team_members: 3 }))).toEqual({ products: { text: "6 products", tone: "plain" }, people: "3 people" });
  });

  it("says never signed in, and turns amber after a week away", () => {
    expect(lastSeen(shop(), NOW)).toEqual({ text: "Never signed in", tone: "red" });
    expect(lastSeen(shop({ last_seen_at: "2026-12-13T20:00:00Z" }), NOW)).toEqual({ text: "Signed in today", tone: "plain" });
    expect(lastSeen(shop({ last_seen_at: "2026-12-03T20:00:00Z" }), NOW)).toEqual({ text: "Signed in 10 days ago", tone: "amber" });
  });

  it("says what a store locked for an unpaid month may still sell, and nothing for a shop that is not locked", () => {
    const unpaid = (left: number | null) => shop({ state: "unpaid_locked", lock_orders_left: left });
    expect(storeLine(unpaid(38))).toEqual({
      short: "Store: 38 left",
      full: "The locked store takes 38 more orders, then stops",
      tone: "plain",
    });
    expect(storeLine(unpaid(1))?.full).toBe("The locked store takes 1 more order, then stops");
    expect(storeLine(unpaid(0))).toEqual({ short: "Store stopped", full: "The locked store stopped taking orders", tone: "red" });
    expect(storeLine(unpaid(null))).toBeNull();
  });

  it("says that after an ended trial the orders left are for every new order, not the store alone", () => {
    expect(storeLine(shop({ state: "trial_unpaid", lock_orders_left: 38 }))).toEqual({
      short: "Orders: 38 left",
      full: "The trial ended: it takes 38 more orders from the store, the till or typed in, then stops",
      tone: "plain",
    });
    expect(storeLine(shop({ state: "trial_unpaid", lock_orders_left: 0 }))).toEqual({
      short: "Orders stopped",
      full: "The trial ended and its orders are used: no new orders until it pays",
      tone: "red",
    });
    expect(storeLine(shop({ state: "trial_unpaid", lock_orders_left: 2 }), "ar")?.short).toBe("الطلبات: باقي 2");
  });

  it("says when the last order came and how many there ever were", () => {
    expect(orderLines(shop(), NOW)).toEqual({ last: "No order yet", ever: "0 ever" });
    expect(orderLines(shop({ orders_total: 5891, last_order_at: "2026-12-13T09:00:00Z" }), NOW)).toEqual({ last: "Last yesterday", ever: "5,891 ever" });
  });

  it("names the caller only when it is not the shop's own staff member", () => {
    const call = { at: "2026-12-14T10:00:00Z", by: "Noor", outcome: "no_answer" };
    expect(ownerLine(shop(), NOW)).toEqual({ owner: "No owner yet", call: "Nobody called yet" });
    expect(ownerLine(shop({ owner_name: "Noor", last_call: call }), NOW).call).toBe("Called 2 h ago · no answer");
    expect(ownerLine(shop({ owner_name: "Mohammed", last_call: call }), NOW).call).toBe("Noor called 2 h ago · no answer");
  });
});

describe("in Arabic (Merchants page in Arabic)", () => {
  it("says the setup, the clock and the calls in Iraqi words", () => {
    expect(setupLine(shop({ products: 0, team_members: 2 }), "ar")).toEqual({
      products: { text: "ماكو منتجات بعد", tone: "amber" },
      people: "شخصين",
    });
    expect(setupLine(shop({ products: 3, team_members: 1 }), "ar").products.text).toBe("3 منتجات");
    expect(shopFacts(shop(), NOW, "ar").clock).toEqual({ label: "مقفول من", value: "4 أيام", tone: "red" });
    expect(daysAgo("2026-12-13T12:00:00Z", NOW, "ar")).toBe("البارحة");
    expect(lastSeen(shop({ last_seen_at: null }), NOW, "ar").text).toBe("ما دخل أبد");
    expect(ownerLine(shop({ owner_name: null, last_call: null }), NOW, "ar")).toEqual({ owner: "ماكو مسؤول بعد", call: "محد اتصل بعد" });
  });
});

describe("the day a shop stops, on its card and row", () => {
  const facts = {
    tenant_id: "t1", status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
    period_end: "2026-12-17T09:00:00Z", auto_renew: true, wallet_iqd: 21_000, charge_iqd: 30_000, daily_fees_iqd: 400,
  };
  const paying = (over: Partial<DeskShop> = {}) => shop({ state: "paying", renews_at: facts.period_end, wallet_iqd: 21_000, short_iqd: 0, stop_facts: facts, ...over });

  it("says the day and what is short, fees until then counted", () => {
    expect(shopFacts(paying(), NOW).cover).toEqual({ text: "Stops Thu 17 Dec", under: "Short 10,200", tone: "red" });
    expect(shopFacts(paying(), NOW, "ar").cover).toMatchObject({ text: "يوكف 17 كانون الأول", under: "ناقص 10,200" });
  });

  it("shows the charge of that day, the one the sum is made of", () => {
    expect(shopFacts(paying(), NOW).charge.value).toBe("30,000 IQD");
  });

  it("says a covered charge without a day, and a trial far from its end without alarm", () => {
    expect(shopFacts(paying({ stop_facts: { ...facts, wallet_iqd: 90_000 } }), NOW).cover).toEqual({ text: "Covers next charge", tone: "green" });
    const trial = paying({ state: "trial", stop_facts: { ...facts, status: "trial", trial_ends_at: "2026-12-26T09:00:00Z" } });
    expect(shopFacts(trial, NOW).cover).toEqual({ text: "Stops Sat 26 Dec", under: "Short 9,000", tone: "plain" });
  });

  it("promises nothing past today when the facts could not be read", () => {
    expect(shopFacts(paying({ stop_facts: null }), NOW).cover).toEqual({ text: "Wallet has it today", tone: "plain" });
    expect(shopFacts(paying({ stop_facts: null, state: "renew_short", short_iqd: 4_000 }), NOW).cover).toEqual({ text: "Short 4,000", tone: "red" });
  });

  it("keeps a locked shop's own words", () => {
    expect(shopFacts(shop({ state: "unpaid_locked", stop_facts: { ...facts, locked: true } }), NOW).cover).toEqual({ text: "Short 25,000", tone: "red" });
  });
});
