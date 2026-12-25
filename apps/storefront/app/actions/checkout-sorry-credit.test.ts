import { describe, it, expect, vi, beforeEach } from "vitest";
import { creditCookieValue } from "@scheniders/shared";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// The shop's sorry credit comes off by itself for the number it was given on,
// after every other discount, and is taken with the order in one database
// call (packages/supabase/tests/behaviour/sorry-credit.*). These hold the
// server's side of that: what it asks for, what it tells the shopper, and
// that nobody is charged more than the form showed.

const jar = vi.hoisted(() => ({ credit: undefined as string | undefined }));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })),
  cookies: async () => ({
    get: (name: string) => (name === "sb_credit" && jar.credit ? { name, value: jar.credit } : undefined),
  }),
}));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { CREDIT_CHANGED_MESSAGE, CREDIT_UNREAD_MESSAGE } from "@/lib/customer-credit";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const CODE = "0123456789abcdef0123";

type RpcHandler = (args: Row) => { data: unknown; error: { message: string; hint?: string } | null };

const placed: RpcHandler = () => ({ data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-0001" }, error: null });

function install(rpc: Record<string, RpcHandler>) {
  const fake = createFakeSupabase(
    {
      tenants: [
        {
          id: TENANT,
          status: "active",
          restrictions: null,
          store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
        },
      ],
      products: [
        {
          id: PERFUME,
          tenant_id: TENANT,
          name: "Perfume",
          short_name: null,
          price: 35000,
          website_price: null,
          status: "active",
          is_visible: true,
          is_archived: false,
          is_supply: false,
        },
      ],
      product_variants: [],
      product_tiered_pricing: [],
      product_order_bumps: [],
      abandoned_carts: [],
      orders: [],
    },
    { rpc: { create_storefront_order: placed, create_storefront_order_with_credit: placed, ...rpc } },
  );
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const order = {
  tenantId: TENANT,
  customer: {
    customer_name: "Ali Hassan",
    phone: "+964 770 123 4567",
    governorate_code: "BG",
    city: "Baghdad",
    address_details: "Street 14",
  },
  items: [{ product_id: PERFUME, variant_id: null, name: "x", variant_name: null, price: 35000, quantity: 1 }],
};

const left = (iqd: number): RpcHandler => () => ({ data: iqd, error: null });
const down: RpcHandler = () => ({ data: null, error: { message: "timeout" } });

function placing(fake: ReturnType<typeof install>) {
  const call = fake.rpcCalls.find((c) => c.fn.startsWith("create_storefront_order"));
  return call && { fn: call.fn, data: call.args._order_data as { price: number; discount_amount: number; credit_iqd?: number } };
}

beforeEach(() => {
  vi.clearAllMocks();
  jar.credit = undefined;
});

describe("sorry credit at checkout", () => {
  it("takes it off for its number with no link opened, and names it on the receipt", async () => {
    const fake = install({ customer_credit_left: left(5000) });
    const res = await submitCheckout(order);
    expect(res).toMatchObject({ success: true, credit: 5000, total: 35000 });
    expect(fake.rpcCalls.find((c) => c.fn === "customer_credit_left")?.args).toEqual({ _tenant_id: TENANT, _phone: "07701234567" });
    expect(placing(fake)).toMatchObject({
      fn: "create_storefront_order_with_credit",
      data: { price: 30000, discount_amount: 5000, credit_iqd: 5000 },
    });
  });

  it("never takes more than the goods cost", async () => {
    const fake = install({ customer_credit_left: left(50000) });
    const res = await submitCheckout(order);
    expect(res).toMatchObject({ success: true, credit: 35000, total: 5000 });
    expect(placing(fake)?.data).toMatchObject({ price: 0, credit_iqd: 35000 });
  });

  it("places a plain order when nothing waits", async () => {
    const fake = install({ customer_credit_left: left(0) });
    const res = await submitCheckout(order);
    expect(res.success).toBe(true);
    expect(res).not.toHaveProperty("credit");
    expect(placing(fake)?.fn).toBe("create_storefront_order");
    expect(placing(fake)?.data).not.toHaveProperty("credit_iqd");
  });

  it("keeps the order of a shopper with no link when the credit can't be read", async () => {
    const fake = install({ customer_credit_left: down });
    expect((await submitCheckout(order)).success).toBe(true);
    expect(placing(fake)?.fn).toBe("create_storefront_order");
  });

  it("stops the order of a shopper who came with the link instead of charging more", async () => {
    jar.credit = creditCookieValue(TENANT, CODE);
    const fake = install({ customer_credit_left: down });
    expect(await submitCheckout(order)).toMatchObject({ success: false, error: CREDIT_UNREAD_MESSAGE, retryable: true });
    expect(placing(fake)).toBeUndefined();
  });

  it("asks again when another order took the credit first", async () => {
    install({
      customer_credit_left: left(5000),
      create_storefront_order_with_credit: () => ({ data: null, error: { message: "CREDIT_CHANGED: 0", hint: "CREDIT_CHANGED" } }),
    });
    expect(await submitCheckout(order)).toMatchObject({ success: false, error: CREDIT_CHANGED_MESSAGE });
  });

  it("tells the new total without the credit, so a made-up total can't ask what a number holds", async () => {
    const fake = install({ customer_credit_left: left(5000) });
    const refused = await submitCheckout({ ...order, shownTotal: 1000 });
    expect(refused).toMatchObject({ success: false, totalChanged: { total: 40000, goods: 35000, deliveryFee: 5000 } });
    expect(refused.error).toContain("40,000");
    expect(placing(fake)).toBeUndefined();
    // They agree to that total, and pay less.
    expect(await submitCheckout({ ...order, shownTotal: 40000 })).toMatchObject({ success: true, credit: 5000, total: 35000 });
  });

  it("tells it with the credit to the browser that came by this number's own link", async () => {
    jar.credit = creditCookieValue(TENANT, CODE);
    const link = (same_phone: boolean): RpcHandler => () => ({ data: [{ left_iqd: 5000, last_day: "2027-02-22", same_phone }], error: null });
    install({ customer_credit_left: left(5000), customer_credit_by_link: link(true) });
    expect(await submitCheckout({ ...order, shownTotal: 1000 })).toMatchObject({ totalChanged: { total: 35000, goods: 30000 } });
    install({ customer_credit_left: left(5000), customer_credit_by_link: link(false) });
    expect(await submitCheckout({ ...order, shownTotal: 1000 })).toMatchObject({ totalChanged: { total: 40000, goods: 35000 } });
  });
});
