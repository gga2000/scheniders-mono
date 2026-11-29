import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createFakeSupabase,
  type FakeSupabaseOptions,
  type Row,
} from "@/lib/testing/fake-supabase";

// =====================================================================
// Discount code use limits (security week #7).
// =====================================================================
// submitCheckout prices the coupon from the PUBLISHED config and hands
// create_storefront_order the code's key and limits; the database counts and
// records the use. When it refuses (this phone already used the code, or no
// uses are left) nothing is placed: the shopper gets a plain line saying why,
// points spent on the attempt come back, and no new order's side effects run.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("@/lib/draft-view", () => ({
  isDraftViewRequest: vi.fn(async () => false),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })),
}));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";
import { COUPON_USED_BY_PHONE_HINT, COUPON_USED_UP_HINT } from "@/lib/coupon-limits";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const NEW_ORDER = "11111111-1111-4111-8111-111111111111";

function tables(discounts: Row[]): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: TENANT,
        status: "active",
        restrictions: null,
        store_config_v2: {
          commerce: {
            shipping: { default_rate: { fee_iqd: 5000 } },
            discounts,
            loyalty: { enabled: true, earn_per_iqd: 0.001, redeem_value_iqd: 1, max_redeem_pct: 100 },
          },
        },
      },
    ],
    products: [
      {
        id: PERFUME,
        tenant_id: TENANT,
        name: "Perfume",
        short_name: null,
        price: 40000,
        website_price: null,
        status: "active",
        is_visible: true,
        is_archived: false,
        is_supply: false,
        stock_quantity: 50,
        reserved_quantity: 0,
      },
    ],
    product_variants: [],
    product_tiered_pricing: [],
    product_order_bumps: [],
    abandoned_carts: [],
    referrals: [],
    orders: [],
    customer_points: [{ tenant_id: TENANT, phone: "07701234567", balance: 2000 }],
  };
}

function install(t: Record<string, Row[]>, rpc: FakeSupabaseOptions["rpc"]) {
  const fake = createFakeSupabase(t, { rpc });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const created = () => ({ data: { id: NEW_ORDER, order_id: "SH-0001" }, error: null });
const refused = (hint: string) => () => ({
  data: null,
  error: { message: "refused", code: "P0001", hint },
});

const customer = {
  customer_name: "Ali Hassan",
  phone: "0770 123 4567",
  governorate_code: "BG",
  city: "Baghdad",
  address_details: "Street 14",
};
const items = [{ product_id: PERFUME, variant_id: null, name: "x", variant_name: null, price: 40000, quantity: 1 }];

function orderData(fake: ReturnType<typeof install>): Row | undefined {
  return fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data as Row | undefined;
}

beforeEach(() => vi.clearAllMocks());

describe("submitCheckout → coupon use limits", () => {
  it("hands over an old code (no limit fields) as once per phone, no cap", async () => {
    const fake = install(tables([{ code: "Welcome10", kind: "percent", value: 10 }]), {
      create_storefront_order: created,
    });
    const res = await submitCheckout({ tenantId: TENANT, customer, couponCode: " WELCOME10 ", items });
    expect(res).toMatchObject({ success: true, discount: { code: "Welcome10", amount: 4000 } });
    const order = orderData(fake);
    expect(order?.coupon).toEqual({ code_lower: "welcome10", once_per_phone: true, max_uses: null });
    expect(order?.discount_amount).toBe(4000);
    // The phone the database keys the use on is the canonical one.
    expect(order?.phone).toBe("07701234567");
  });

  it("hands over the merchant's switch and cap from the published config", async () => {
    const fake = install(
      tables([{ code: "EID", kind: "fixed", value: 5000, once_per_phone: false, max_uses: 200 }]),
      { create_storefront_order: created },
    );
    const res = await submitCheckout({ tenantId: TENANT, customer, couponCode: "eid", items });
    expect(res.success).toBe(true);
    expect(orderData(fake)?.coupon).toEqual({ code_lower: "eid", once_per_phone: false, max_uses: 200 });
  });

  it("sends no coupon when no code applies", async () => {
    const codes = [{ code: "MIN", kind: "fixed", value: 5000, min_subtotal_iqd: 100000 }];
    for (const couponCode of [undefined, "NOPE", "MIN"]) {
      const fake = install(tables(codes), { create_storefront_order: created });
      const res = await submitCheckout({ tenantId: TENANT, customer, couponCode, items });
      expect(res.success).toBe(true);
      expect(orderData(fake)?.coupon).toBeUndefined();
      expect(orderData(fake)?.discount_amount).toBe(0);
    }
  });

  it("refuses with a plain line when this phone already used the code", async () => {
    install(tables([{ code: "ONCE", kind: "fixed", value: 5000 }]), {
      create_storefront_order: refused(COUPON_USED_BY_PHONE_HINT),
    });
    const res = await submitCheckout({ tenantId: TENANT, customer, couponCode: "ONCE", items });
    expect(res.success).toBe(false);
    expect(res.couponRefused).toBe("used_by_phone");
    expect(res.error).toContain("بهذا الرقم");
    expect(res.error).toContain("احذف الكود");
    expect(res.error).not.toContain("فشل");
    // The shopper must act; resending the same order cannot succeed.
    expect(res.retryable).toBeUndefined();
    expect(res.orderId).toBeUndefined();
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("refuses with a plain line when the code has no uses left", async () => {
    install(tables([{ code: "LAST", kind: "fixed", value: 5000, max_uses: 1 }]), {
      create_storefront_order: refused(COUPON_USED_UP_HINT),
    });
    const res = await submitCheckout({ tenantId: TENANT, customer, couponCode: "LAST", items });
    expect(res).toMatchObject({ success: false, couponRefused: "used_up" });
    expect(res.error).toContain("انتهت مرات استخدام");
    expect(res.retryable).toBeUndefined();
  });

  it("gives back the points spent on an order the coupon limit refused", async () => {
    const fake = install(tables([{ code: "ONCE", kind: "fixed", value: 5000 }]), {
      create_storefront_order: refused(COUPON_USED_BY_PHONE_HINT),
      consume_rate_limit: () => ({
        data: [{ allowed: true, remaining: 5, reset_at: new Date(Date.now() + 60_000).toISOString() }],
        error: null,
      }),
      lookup_order: () => ({ data: [{ order_number: "4260910007", status: "delivered" }], error: null }),
    });
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      couponCode: "ONCE",
      items,
      redeemPoints: 2000,
      loyaltyOrderNumber: "4260910007",
    });
    expect(res.couponRefused).toBe("used_by_phone");
    expect(
      fake.rpcCalls
        .filter((c) => c.fn === "adjust_customer_points")
        .map((c) => [c.args._reason, c.args._delta]),
    ).toEqual([
      ["redeem", -2000],
      ["redeem_refund", 2000],
    ]);
  });
});
