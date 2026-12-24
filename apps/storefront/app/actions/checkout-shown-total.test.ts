import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushAfter } from "@/lib/testing/after-tasks";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// Order path audit, A5 and A10. The shopper is never charged more than the
// button showed without agreeing, a discount never goes missing because a
// read failed, and an order a paused shop refuses is kept for the merchant.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { isDraftViewRequest } from "@/lib/draft-view";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
type RpcHandler = (args: Row) => { data: unknown; error: { message: string; code?: string; hint?: string } | null };
const ORDER = "11111111-1111-4111-8111-111111111111";

function tables(tenant: Row = {}, commerce: Row = {}): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: TENANT,
        status: "active",
        plan: "growth",
        restrictions: null,
        store_config: { contact: { whatsapp_number: "07800000001" } },
        store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, ...commerce } },
        ...tenant,
      },
    ],
    products: [
      {
        id: PERFUME, tenant_id: TENANT, name: "Perfume", short_name: null, price: 35000, website_price: null,
        status: "active", is_visible: true, is_archived: false, is_supply: false,
      },
    ],
    product_variants: [],
    product_tiered_pricing: [],
    product_order_bumps: [],
    abandoned_carts: [],
    offers: [],
    orders: [],
  };
}

function install(t: Record<string, Row[]>, rpc: Record<string, RpcHandler> = {}, failingTables: string[] = []) {
  const fake = createFakeSupabase(t, {
    rpc: {
      create_storefront_order: () => ({ data: { id: ORDER, order_id: "SH-0001" }, error: null }),
      consume_rate_limit: () => ({
        data: [{ allowed: true, remaining: 5, reset_at: new Date(Date.now() + 60_000).toISOString() }],
        error: null,
      }),
      capture_storefront_cart: () => ({ data: "33333333-3333-4333-8333-333333333333", error: null }),
      ...rpc,
    },
    failingTables,
  });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const order = {
  tenantId: TENANT,
  customer: {
    customer_name: "Ali Hassan",
    phone: "07701234567",
    governorate_code: "BG",
    city: "Baghdad",
    address_details: "Street 14",
  },
  items: [{ product_id: PERFUME, variant_id: null, name: "x", variant_name: null, price: 35000, quantity: 1 }],
};

const placed = (fake: ReturnType<typeof install>) => fake.rpcCalls.filter((c) => c.fn === "create_storefront_order").length;
const captured = (fake: ReturnType<typeof install>) =>
  fake.rpcCalls.filter((c) => c.fn === "capture_storefront_cart").map((c) => c.args);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isDraftViewRequest).mockResolvedValue(false);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("the total the form showed", () => {
  it("places nothing when the order costs more, and places it once the shopper sends the new total", async () => {
    const fake = install(tables());
    // The page was cached while delivery cost 3,000.
    const res = await submitCheckout({ ...order, shownTotal: 38000 });
    expect(res).toMatchObject({ success: false, totalChanged: { total: 40000, goods: 35000, deliveryFee: 5000 } });
    expect(res.error).toContain("40,000");
    expect(placed(fake)).toBe(0);
    const again = await submitCheckout({ ...order, shownTotal: res.totalChanged!.total });
    expect(again).toMatchObject({ success: true, total: 40000 });
    expect(placed(fake)).toBe(1);
  });

  it.each([
    ["the same", 40000],
    ["more than the order costs", 45000],
    ["not sent, by an older page", undefined],
  ])("places the order when the shown total is %s", async (_label, shownTotal) => {
    const fake = install(tables());
    expect(await submitCheckout({ ...order, shownTotal })).toMatchObject({ success: true, total: 40000 });
    expect(placed(fake)).toBe(1);
  });

  it("says the code ended when it no longer counts", async () => {
    const fake = install(tables({}, { discounts: [] }));
    const res = await submitCheckout({ ...order, couponCode: "GONE", shownTotal: 35000 });
    expect(res).toMatchObject({ success: false, totalChanged: { total: 40000, couponEnded: true } });
    expect(placed(fake)).toBe(0);
  });
});

describe("a discount that could not be read", () => {
  it.each(["offers", "product_tiered_pricing", "price_tests"])("stops the order when %s cannot be read, and says to try again", async (table) => {
    const fake = install(tables(), {}, [table]);
    expect(await submitCheckout(order)).toMatchObject({ success: false, retryable: true });
    expect(placed(fake)).toBe(0);
  });
});

describe("an order a paused shop refuses", () => {
  const billing: Record<string, RpcHandler> = {
    create_storefront_order: () => ({ data: null, error: { message: "paused", code: "P0001", hint: "BILLING_PAUSED" } }),
  };
  const adminPause = { status: "limited", restrictions: { blocks: { new_orders: true } } };

  it.each([
    ["locked for billing", {}, billing],
    ["paused by an admin", adminPause, {}],
  ])("is kept as one cart lead when the shop is %s", async (_label, tenant, rpc) => {
    const fake = install(tables(tenant), rpc);
    const res = await submitCheckout(order);
    expect(res).toMatchObject({ success: false, paused: true, storeWhatsapp: "07800000001" });
    await flushAfter();
    expect(captured(fake)).toHaveLength(1);
    expect(captured(fake)[0]).toMatchObject({ _tenant_id: TENANT, _subtotal_iqd: 35000, _delivery_fee_iqd: 5000 });
  });

  it("is not kept from the merchant's own draft view", async () => {
    vi.mocked(isDraftViewRequest).mockResolvedValue(true);
    const fake = install(tables(adminPause));
    await submitCheckout(order);
    await flushAfter();
    expect(captured(fake)).toEqual([]);
  });

  it("is not kept when the store is closed for good", async () => {
    const fake = install(tables({ status: "suspended" }));
    const res = await submitCheckout(order);
    expect(res.paused).toBeUndefined();
    await flushAfter();
    expect(captured(fake)).toEqual([]);
  });
});
