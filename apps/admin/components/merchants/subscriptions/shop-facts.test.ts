import { describe, expect, it } from "vitest";
import type { DeskShop } from "@/lib/subscription-desk";
import { daysAgo, lastSeen, orderLines, ownerLine, shopSignals, storeLine } from "./shop-facts";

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

  it("marks a shop with no products, and names Prime only when it is linked", () => {
    expect(shopSignals(shop())).toEqual([
      { kind: "products", text: "No products yet", tone: "amber" },
      { kind: "people", text: "1 person", tone: "plain" },
    ]);
    expect(shopSignals(shop({ products: 6, team_members: 3, prime_linked: true })).map((s) => s.text)).toEqual(["6 products", "3 people", "Prime linked"]);
  });

  it("says never signed in, and turns amber after a week away", () => {
    expect(lastSeen(shop(), NOW)).toEqual({ text: "Never signed in", tone: "red" });
    expect(lastSeen(shop({ last_seen_at: "2026-12-13T20:00:00Z" }), NOW)).toEqual({ text: "Signed in today", tone: "plain" });
    expect(lastSeen(shop({ last_seen_at: "2026-12-03T20:00:00Z" }), NOW)).toEqual({ text: "Signed in 10 days ago", tone: "amber" });
  });

  it("says what a locked store may still sell, and nothing for a shop that is not locked", () => {
    expect(storeLine(shop({ lock_orders_left: 38 }))).toEqual({ text: "Store takes 38 more orders", tone: "amber" });
    expect(storeLine(shop({ lock_orders_left: 1 }))?.text).toBe("Store takes 1 more order");
    expect(storeLine(shop({ lock_orders_left: 0 }))).toEqual({ text: "Store stopped taking orders", tone: "red" });
    expect(storeLine(shop({ lock_orders_left: null }))).toBeNull();
  });

  it("says no order yet in amber, else when the last one came", () => {
    expect(orderLines(shop(), NOW)).toEqual({ ever: "0 ever", last: { text: "No order yet", tone: "amber" } });
    expect(orderLines(shop({ orders_total: 5891, last_order_at: "2026-12-13T09:00:00Z" }), NOW)).toEqual({
      ever: "5,891 ever",
      last: { text: "Last yesterday", tone: "plain" },
    });
  });

  it("names the caller only when it is not the shop's own staff member", () => {
    const call = { at: "2026-12-14T10:00:00Z", by: "Noor", outcome: "no_answer" };
    expect(ownerLine(shop(), NOW)).toEqual({ owner: "No owner yet", call: "Nobody called yet" });
    expect(ownerLine(shop({ owner_name: "Noor", last_call: call }), NOW).call).toBe("Called 2 h ago · no answer");
    expect(ownerLine(shop({ owner_name: "Mohammed", last_call: call }), NOW).call).toBe("Noor called 2 h ago · no answer");
  });
});
