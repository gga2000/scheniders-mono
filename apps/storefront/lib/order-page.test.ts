import { describe, expect, it } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";
import { loadOrderPage, orderOnTheRoad } from "./order-page";

const TENANT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const ORDER = "11111111-1111-4111-8111-111111111111";
const grants = (level: "full" | "view") => [{ tenantId: TENANT, orderId: ORDER, level, placed: false, exp: Date.now() + 1000 }];
const shop = (over: Row) =>
  createFakeSupabase(
    {
      orders: [{
        id: ORDER, tenant_id: TENANT, order_id: 4261224001, status: "in_transit", price: 20000, delivery_fee: 5000, discount_amount: 0,
        items: [{ product_id: "p", name: "Shirt", price: 20000, quantity: 1 }], customer_name: "Sara", phone: "07701234567",
        governorate_code: "BGD", city: "Karrada", address_details: "near the school", created_at: "2026-12-23T09:00:00Z", version: 1, deleted_at: null, ...over,
      }],
      tenants: [{ id: TENANT, status: "active", settings: {}, store_config_v2: {} }],
      order_shopper_requests: [],
    },
    { rpc: { shopper_order_editable: () => ({ data: false, error: null }) } },
  ).client;
const read = async (over: Row, level: "full" | "view" = "full") => (await loadOrderPage(shop(over), TENANT, grants(level)))?.orders[0];
const bar = async (over: Row) => (await orderOnTheRoad(shop(over), TENANT, grants("full")))?.collect;

describe("the shopper's order page money", () => {
  it("asks at the door for what the courier collects", async () => {
    expect((await read({}))?.money).toMatchObject({ total: 25000, collect: 25000, pay: 0, adjustment: 0 });
    expect(await bar({})).toBe(25000);
  });

  it("asks for nothing on a paid order, and keeps what it was worth", async () => {
    expect((await read({ payment_status: "paid" }))?.money).toMatchObject({ total: 25000, collect: 0 });
    expect(await bar({ payment_status: "paid" })).toBeNull();
  });

  it("adds up on a replacement, and says what the driver gives back", async () => {
    expect((await read({ is_replacement: true, price: -10000 }))?.money).toMatchObject({ adjustment: -30000, collect: 0, pay: 5000 });
  });

  it("keeps a gift's price from someone who may only look", async () => {
    const gift = await read({ is_gift: true, payer: "recipient" }, "view");
    expect([gift?.money, gift?.lines[0]?.price]).toEqual([null, 0]);
    expect((await read({ is_gift: true, payer: "sender" }))?.money).toMatchObject({ total: 25000, collect: 0 });
    expect(await bar({ is_gift: true, payer: "recipient" })).toBeNull();
  });
});
