import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/price-tests", () => ({
  runningPriceTestsFresh: vi.fn(async () => []),
  currentVisitorKey: vi.fn(async () => null),
  visitorPrices: vi.fn(() => new Map()),
}));
vi.mock("@/lib/store-offers", () => ({ liveOffersFresh: vi.fn(async () => ({ rules: [], groups: [] })) }));
vi.mock("@/lib/offer-key", () => ({ visitorOffers: vi.fn(async () => ({ code: null, off: new Set() })) }));

import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";
import { orderPageActionSchema, runOrderPageAction, type OrderPageAction } from "./order-page-actions";

const TENANT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const OTHER = "0e0e0e0e-e5f6-4789-ab12-cd34ef567890";
const ORDER = "11111111-1111-4111-8111-111111111111";
const SHIRT = "22222222-2222-4222-8222-222222222222";
const FOREIGN = "33333333-3333-4333-8333-333333333333";
const SMALL = "44444444-4444-4444-8444-444444444441";
const LARGE = "44444444-4444-4444-8444-444444444442";
const OFF = "44444444-4444-4444-8444-444444444443";
const NOW = Date.UTC(2026, 11, 24, 9);
const grant = (level: "full" | "view" = "full", tenantId = TENANT) => ({ tenantId, orderId: ORDER, level, placed: false, exp: NOW + 1000 });

const product = (over: Row = {}): Row => ({
  id: SHIRT, tenant_id: TENANT, name: "Shirt", display_name: "قميص", short_name: null, image_url: null, tag_color: null,
  price: 20000, website_price: null, box_slots: null, sell_unit: null, booking_enabled: false, stock_quantity: 5, reserved_quantity: 0,
  storefront_stock: null, storefront_sold_out: false, is_visible: true, status: "active", is_archived: false, is_supply: false, ...over,
});
const variant = (id: string, name: string, over: Row = {}): Row => ({
  id, product_id: SHIRT, tenant_id: TENANT, name, price: null, image_url: null, is_enabled: true, display_order: 1, ...over,
});
const line = (over: Row = {}): Row => ({ product_id: SHIRT, variant_id: SMALL, name: "Shirt", variant_name: "S", price: 20000, quantity: 1, ...over });

let editable = true;
let replies: Record<string, unknown>;
function shop(over: Row = {}) {
  return createFakeSupabase(
    {
      orders: [{
        id: ORDER, tenant_id: TENANT, order_id: 4261224001, status: "new", items: [line()], price: 20000, delivery_fee: 5000, discount_amount: 0,
        customer_name: "Sara", phone: "07701234567", governorate_code: "BGD", city: "Karrada", address_details: "near the school",
        created_at: "2026-12-23T09:00:00Z", delivered_at: null, version: 4, is_return: false, self_confirmed_at: null, needs_attention: false, deleted_at: null, ...over,
      }],
      tenants: [{ id: TENANT, status: "active", settings: {}, store_config_v2: {} }],
      products: [product(), product({ id: FOREIGN, tenant_id: OTHER })],
      product_variants: [variant(SMALL, "S"), variant(LARGE, "L", { price: 22000, sku: "SH-L" }), variant(OFF, "XL", { is_enabled: false })],
      product_tiered_pricing: [],
    },
    {
      rpc: Object.fromEntries(
        ["shopper_order_editable", "shopper_edit_order", "shopper_confirm_order", "shopper_cancel_order", "shopper_send_request", "cod_risk_signals"].map((fn) => [
          fn,
          () => ({ data: fn === "shopper_order_editable" ? editable : (replies[fn] ?? null), error: null }),
        ]),
      ),
    },
  );
}
const run = async (input: OrderPageAction, over: Row = {}, as = grant()) => {
  const db = shop(over);
  const outcome = await runOrderPageAction(db.client, as, input, NOW);
  return { outcome, calls: db.rpcCalls.filter((c) => c.fn !== "shopper_order_editable") };
};

beforeEach(() => {
  editable = true;
  replies = { shopper_edit_order: 5, shopper_confirm_order: "2026-12-24T09:00:00Z", shopper_cancel_order: true, shopper_send_request: "sent" };
});

describe("runOrderPageAction", () => {
  it("changes nothing for a browser that may only look, or through another shop", async () => {
    for (const as of [grant("view"), grant("full", OTHER)]) {
      expect(await run({ action: "confirm" }, {}, as)).toEqual({ outcome: { ok: false, error: "gone" }, calls: [] });
    }
  });

  it("writes on the version it read, for this shop's order", async () => {
    const { outcome, calls } = await run({ action: "address", governorate: "basra", details: "Zubair, by the bridge" });
    expect(outcome).toEqual({ ok: true });
    expect(calls[0]?.args).toMatchObject({ _order_id: ORDER, _tenant_id: TENANT, _version: 4, _patch: { city: "البصرة", address_details: "Zubair, by the bridge" } });
    const older = await run({ action: "address", governorate: "basra", city: "Zubair", details: "by the bridge" });
    expect(older.calls[0]?.args).toMatchObject({ _patch: { city: "البصرة", address_details: "Zubair, by the bridge" } });
  });

  it("says the order changed when the version moved on", async () => {
    replies.shopper_edit_order = null;
    expect((await run({ action: "address", governorate: "basra", details: "Zubair, by the bridge" })).outcome).toEqual({ ok: false, error: "changed" });
  });

  it("is closed once packed", async () => {
    editable = false;
    for (const input of [{ action: "phone", phone: "07801234567" }, { action: "swap", line: 0, variant_id: LARGE }, { action: "cancel", reason: "price" }] satisfies OrderPageAction[]) {
      expect(await run(input)).toEqual({ outcome: { ok: false, error: "closed" }, calls: [] });
    }
  });

  it("checks a new phone like a new order's, and refuses one that is not a mobile", async () => {
    const { calls } = await run({ action: "phone", phone: "0780 123 4567" });
    expect(calls.map((c) => c.fn)).toEqual(["cod_risk_signals", "shopper_edit_order"]);
    expect(calls[0]?.args).toMatchObject({ _tenant_id: TENANT, _phone: "07801234567" });
    expect((await run({ action: "phone", phone: "123" })).outcome).toEqual({ ok: false, error: "phone" });
    expect((await run({ action: "phone", phone: "07801234567" }, { status: "confirmed" })).outcome).toEqual({ ok: false, error: "closed" });
  });

  it("swaps the size at the store's price, not the page's", async () => {
    const { calls } = await run({ action: "swap", line: 0, variant_id: LARGE });
    expect(calls[0]?.args._patch).toMatchObject({ price: 22000, items: [{ variant_id: LARGE, variant_name: "L", price: 22000 }] });
  });

  it("does not sell a size that is off, a sold out product or another shop's", async () => {
    expect((await run({ action: "swap", line: 0, variant_id: OFF })).outcome).toEqual({ ok: false, error: "sold_out" });
    expect((await run({ action: "add", product_id: FOREIGN, variant_id: null })).outcome).toEqual({ ok: false, error: "sold_out" });
  });

  it("leaves a line that was priced by an offer alone", async () => {
    const outcome = (await run({ action: "swap", line: 0, variant_id: LARGE }, { items: [line({ offer_id: "x" })] })).outcome;
    expect(outcome).toEqual({ ok: false, error: "invalid" });
  });

  it("swaps a line the shop added by hand, and puts the new size's code on it", async () => {
    const { calls } = await run({ action: "swap", line: 0, variant_id: LARGE }, { items: [line({ sku: "SH-S", compare_at_price: 25000 })] });
    const patch = calls[0]?.args._patch as { items: Row[] };
    expect(patch.items[0]).toMatchObject({ variant_id: LARGE, sku: "SH-L" });
    expect(patch.items[0]?.compare_at_price).toBeUndefined();
  });

  it("adds and swaps nothing on an order already paid, where the courier collects nothing", async () => {
    for (const input of [{ action: "swap", line: 0, variant_id: LARGE }, { action: "add", product_id: SHIRT, variant_id: SMALL }] satisfies OrderPageAction[]) {
      expect(await run(input, { payment_status: "paid" })).toEqual({ outcome: { ok: false, error: "closed" }, calls: [] });
    }
  });

  it("adds one more of the same piece to its line", async () => {
    const { calls } = await run({ action: "add", product_id: SHIRT, variant_id: SMALL });
    expect(calls[0]?.args._patch).toMatchObject({ price: 40000, items: [{ variant_id: SMALL, quantity: 2 }] });
  });

  it("cancels before the shop confirmed and asks after it", async () => {
    expect((await run({ action: "cancel", reason: "price" })).calls[0]).toMatchObject({ fn: "shopper_cancel_order", args: { _reason: "السعر ما عجبه" } });
    expect((await run({ action: "cancel", reason: "price" }, { status: "confirmed" })).calls[0]).toMatchObject({
      fn: "shopper_send_request",
      args: { _kind: "cancel", _details: { reason: "price" } },
    });
  });

  it("takes another day from tomorrow to two weeks, by Baghdad's calendar", async () => {
    const ask = async (day: string) => (await run({ action: "not_home", details: { choice: "other_day", day } }, { status: "in_transit" })).outcome.ok;
    expect(await Promise.all(["2026-12-24", "2026-12-25", "2027-01-07", "2027-01-08", "2026-13-45"].map(ask))).toEqual([false, true, true, false, false]);
  });

  it("stores the exchange with the store's own names and prices, inside the window only", async () => {
    const ask: OrderPageAction = { action: "exchange", line: 0, reason: "small", want_product_id: SHIRT, want_variant_id: LARGE };
    const { calls } = await run(ask, { status: "delivered", delivered_at: "2026-12-20T09:00:00Z" });
    expect(calls[0]?.args._details).toMatchObject({ back: { variant_id: SMALL, price: 20000 }, want: { variant_id: LARGE, name: "Shirt", price: 22000 } });
    expect((await run(ask, { status: "delivered", delivered_at: "2026-12-10T09:00:00Z" })).outcome).toEqual({ ok: false, error: "closed" });
  });
});

describe("orderPageActionSchema", () => {
  it("drops a price or a status the page sends along", () => {
    expect(orderPageActionSchema.parse({ action: "confirm", price: 1, status: "completed" })).toEqual({ action: "confirm" });
    expect(orderPageActionSchema.safeParse({ action: "delete" }).success).toBe(false);
  });
});
