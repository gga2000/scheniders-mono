import { describe, it, expect, vi, beforeEach } from "vitest";
import { priceListCookieValue } from "@scheniders/shared";
import { flushAfter } from "@/lib/testing/after-tasks";
import { createFakeSupabase } from "@/lib/testing/fake-supabase";

// An order by a shopper who came through the shop's price list counts for the
// list, once it is placed, and never holds the order up.

const jar = vi.hoisted(() => ({ list: undefined as string | undefined }));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })),
  cookies: async () => ({ get: (name: string) => (name === "sb_list" && jar.list ? { name, value: jar.list } : undefined) }),
}));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const ORDER = "11111111-1111-4111-8111-111111111111";
const CODE = "a1b2c3d4e5f6";

async function placeOrder() {
  const fake = createFakeSupabase(
    {
      tenants: [{ id: TENANT, status: "active", restrictions: null, store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } } }],
      products: [{ id: PERFUME, tenant_id: TENANT, name: "Perfume", short_name: null, price: 35000, website_price: null, status: "active", is_visible: true, is_archived: false, is_supply: false }],
      product_variants: [],
      product_tiered_pricing: [],
      product_order_bumps: [],
      abandoned_carts: [],
      orders: [],
    },
    { rpc: { create_storefront_order: () => ({ data: { id: ORDER, order_id: "SH-0001" }, error: null }), customer_credit_left: () => ({ data: 0, error: null }) } },
  );
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  const res = await submitCheckout({
    tenantId: TENANT,
    customer: { customer_name: "Ali Hassan", phone: "+964 770 123 4567", governorate_code: "BG", city: "Baghdad", address_details: "Street 14" },
    items: [{ product_id: PERFUME, variant_id: null, name: "x", variant_name: null, price: 35000, quantity: 1 }],
  });
  expect(res.success).toBe(true);
  await flushAfter();
  return fake.rpcCalls.filter((c) => c.fn === "count_price_list_order").map((c) => c.args);
}

beforeEach(() => {
  vi.clearAllMocks();
  jar.list = undefined;
});

describe("an order from the price list", () => {
  it("counts for the list the shopper came through", async () => {
    jar.list = priceListCookieValue(TENANT, CODE);
    expect(await placeOrder()).toEqual([{ _tenant_id: TENANT, _code: CODE, _order_id: ORDER }]);
  });

  it("counts nothing for another shop's list, or none", async () => {
    jar.list = priceListCookieValue("0e0e0e0e-b5a6-4789-8f12-cd34ef567890", CODE);
    expect(await placeOrder()).toEqual([]);
    jar.list = undefined;
    expect(await placeOrder()).toEqual([]);
  });
});
