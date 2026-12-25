import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// The server is the only source of price truth.
// =====================================================================
// Every test here posts what a browser could post — including prices it has
// no business sending — and asserts on what the server RECORDS: the line
// prices and totals handed to create_storefront_order, and the total returned to
// the client. Tenant filters are exercised for real: the in-memory double
// applies `.eq("tenant_id", …)`, so another tenant's cheaper tier or offer
// only stays out of the order if the checkout actually scoped its query.
// =====================================================================

// No price test runs unless a test sets one (lib/price-tests).
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTests: vi.fn(async () => []),
  runningPriceTestsFresh: vi.fn(async () => []),
  currentVisitorKey: vi.fn(async () => undefined),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
// A real shopper, not a draft-view session: the check reads the request's
// cookies, which do not exist outside a Next request scope.
vi.mock("@/lib/draft-view", () => ({
  isDraftViewRequest: vi.fn(async () => false),
}));
/** The shopper's cookies; empty unless a test sets some. */
const jar: Record<string, string> = vi.hoisted(() => ({}));
// The checkout rate limit has its own suite (checkout-rate-limit.test.ts).
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (name: string) => (name in jar ? { value: jar[name] } : undefined) }),
}));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { verifyUpsellProof } from "@/lib/order-upsell-proof";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";
import { flushAfter } from "@/lib/testing/after-tasks";
import { currentVisitorKey, runningPriceTestsFresh } from "@/lib/price-tests";
import { priceTestArmFor } from "@scheniders/shared";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER_TENANT = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";

function product(id: string, price: number, over: Row = {}): Row {
  return {
    id,
    tenant_id: TENANT,
    name: `Product ${id.slice(0, 4)}`,
    short_name: null,
    price,
    website_price: null,
    status: "active",
    is_visible: true,
    is_archived: false,
    is_supply: false,
    stock_quantity: 50,
    reserved_quantity: 0,
    ...over,
  };
}

function baseTables(over: Record<string, Row[]> = {}): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: TENANT,
        status: "active",
        plan: "growth",
        restrictions: null,
        store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } } } },
      },
    ],
    products: [product(PERFUME, 35000)],
    product_variants: [],
    product_tiered_pricing: [
      { tenant_id: TENANT, product_id: PERFUME, min_quantity: 2, max_quantity: 2, price: 32500 },
      { tenant_id: TENANT, product_id: PERFUME, min_quantity: 3, max_quantity: null, price: 30000 },
      // Another tenant's row for the same product id must never price it.
      { tenant_id: OTHER_TENANT, product_id: PERFUME, min_quantity: 1, max_quantity: null, price: 1 },
    ],
    product_order_bumps: [],
    abandoned_carts: [],
    ...over,
  };
}

function install(tables: Record<string, Row[]>, failingTables: string[] = [], rpc: FakeSupabaseOptions["rpc"] = {}) {
  const fake = createFakeSupabase(tables, {
    failingTables,
    rpc: {
      create_storefront_order: () => ({
        data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-0001" },
        error: null,
      }),
      ...rpc,
    },
  });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const customer = {
  customer_name: "Ali Hassan",
  phone: "07701234567",
  governorate_code: "BG",
  city: "Baghdad",
  address_details: "Street 14",
};

function line(productId: string, price: number, quantity: number) {
  return { product_id: productId, variant_id: null, name: "client name", variant_name: null, price, quantity };
}

type OrderData = {
  items: Array<{ product_id: string; price: number; quantity: number }>;
  price: number;
  delivery_fee: number;
  discount_amount: number;
  governorate_code: string;
  offer_key?: { code_id: string; saved_iqd: number };
  offer_rows?: Array<{ offer_id: string; kind: string; saved_iqd: number }>;
};

function recordedOrder(fake: ReturnType<typeof install>): OrderData | undefined {
  const call = fake.rpcCalls.find((c) => c.fn === "create_storefront_order");
  return call?.args._order_data as OrderData | undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const name of Object.keys(jar)) delete jar[name];
});

describe("governorate code on the stored order", () => {
  it("stores the Prime three-letter code, not the storefront two-letter one", async () => {
    const fake = install(baseTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer: { ...customer, governorate_code: "NI", city: "نينوى" },
      items: [line(PERFUME, 30000, 3)],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.governorate_code).toBe("MOS");
  });
});

// The merchant closes a product; the real count never does (lib/storefront-stock).
describe("a product the merchant closed", () => {
  const order = async (over: Row, quantity: number) => {
    const fake = install(baseTables({ products: [product(PERFUME, 35000, over)], product_tiered_pricing: [] }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, quantity)] });
    return { reasons: res.issues?.map((i) => i.reason) ?? [], placed: recordedOrder(fake) !== undefined };
  };

  it.each([
    ["marked out of stock", { storefront_sold_out: true }, 1, ["unavailable"]],
    ["the store's own number is 0", { storefront_stock: 0 }, 1, ["unavailable"]],
    ["more pieces than the store's own number", { storefront_stock: 3 }, 4, ["invalid_quantity"]],
  ])("%s: not ordered", async (_label, over, quantity, reasons) => {
    expect(await order(over, quantity)).toEqual({ reasons, placed: false });
  });

  it.each([
    ["as many as the store's own number", { storefront_stock: 3 }, 3],
    ["nothing left by the real count", { stock_quantity: 0 }, 2],
    ["more than the real count", { stock_quantity: 5, reserved_quantity: 4 }, 3],
  ])("%s: ordered", async (_label, over, quantity) => {
    expect(await order(over, quantity)).toEqual({ reasons: [], placed: true });
  });
});

describe("quantity price breaks", () => {
  it("charges the tier the shopper was shown", async () => {
    const fake = install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 30000, 3)] });
    expect(res.success).toBe(true);
    const order = recordedOrder(fake);
    expect(order?.items[0]).toMatchObject({ product_id: PERFUME, price: 30000, quantity: 3 });
    expect(order?.price).toBe(90000);
    expect(res.total).toBe(90000 + 5000);
  });

  it("rejects a tampered unit price and quotes the server's own", async () => {
    const fake = install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 1, 3)] });
    expect(res.success).toBe(false);
    expect(res.issues).toEqual([
      { product_id: PERFUME, variant_id: null, reason: "price_changed", new_price: 30000 },
    ]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("rejects the tier price at a quantity that has not earned it", async () => {
    const fake = install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 30000, 1)] });
    expect(res.issues?.[0]).toMatchObject({ reason: "price_changed", new_price: 35000 });
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("ignores another tenant's tier for the same product id", async () => {
    const fake = install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 1, 1)] });
    expect(res.issues?.[0]).toMatchObject({ reason: "price_changed", new_price: 35000 });
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("fails closed when the tiers cannot be read", async () => {
    const fake = install(baseTables(), ["product_tiered_pricing"]);
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(res.success).toBe(false);
    expect(recordedOrder(fake)).toBeUndefined();
  });
});

const ADDON = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const BUMP = "c9b2c3d4-e5f6-4789-ab12-cd34ef567890";

function bumpTables(over: Row = {}): Record<string, Row[]> {
  return baseTables({
    products: [product(PERFUME, 35000), product(ADDON, 10000)],
    product_order_bumps: [
      {
        id: BUMP,
        tenant_id: TENANT,
        product_id: PERFUME,
        bump_product_id: ADDON,
        discount_percentage: 30,
        is_active: true,
        ...over,
      },
    ],
  });
}

describe("order bumps", () => {
  it("honours the bump price when the parent is in the same order", async () => {
    const fake = install(bumpTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items[1]).toMatchObject({ product_id: ADDON, price: 7000 });
    expect(recordedOrder(fake)?.price).toBe(42000);
  });

  it("refuses the bump price outside the add-on's dates", async () => {
    const day = 86_400_000;
    for (const dates of [
      { starts_at: new Date(Date.now() + day).toISOString() },
      { ends_at: new Date(Date.now() - day).toISOString() },
    ]) {
      const fake = install(bumpTables(dates));
      const res = await submitCheckout({
        tenantId: TENANT,
        customer,
        items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
      });
      expect(res.issues?.[0]).toMatchObject({ product_id: ADDON, reason: "price_changed", new_price: 10000 });
      expect(recordedOrder(fake)).toBeUndefined();
    }
  });

  it("refuses the bump price on its own — it is not a coupon", async () => {
    const fake = install(bumpTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(ADDON, 7000, 1)] });
    expect(res.issues?.[0]).toMatchObject({ product_id: ADDON, reason: "price_changed", new_price: 10000 });
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("charges full price for an add-on bought beside its parent without the offer", async () => {
    // The cart has no bump UI; the shopper was shown 10,000 and pays 10,000.
    const fake = install(bumpTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 10000, 1)],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items[1]).toMatchObject({ product_id: ADDON, price: 10000 });
  });

  it("discounts one unit of the add-on, never a stack of it", async () => {
    const fake = install(bumpTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 50)],
    });
    expect(res.issues?.[0]).toMatchObject({ product_id: ADDON, reason: "price_changed", new_price: 10000 });
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("P1-1: refuses N duplicate one-unit add-on lines at the bump price", async () => {
    const fake = install(bumpTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1), line(ADDON, 7000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(false);
    expect(res.issues?.filter((x) => x.product_id === ADDON && x.reason === "invalid_quantity")).toHaveLength(2);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("P1-1: discounts one unit of an add-on per order, even across its variants", async () => {
    const t = bumpTables();
    t.product_variants = [
      { id: "v-small", tenant_id: TENANT, product_id: ADDON, price: 10000, is_enabled: true },
      { id: "v-large", tenant_id: TENANT, product_id: ADDON, price: 10000, is_enabled: true },
    ];
    const fake = install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [
        line(PERFUME, 35000, 1),
        { ...line(ADDON, 7000, 1), variant_id: "v-small" },
        { ...line(ADDON, 7000, 1), variant_id: "v-large" },
      ],
    });
    expect(res.issues).toEqual([
      { product_id: ADDON, variant_id: "v-large", reason: "price_changed", new_price: 10000 },
    ]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("P2-2: reciprocal bumps cannot discount every line", async () => {
    const t = bumpTables();
    t.product_order_bumps.push({
      tenant_id: TENANT,
      product_id: ADDON,
      bump_product_id: PERFUME,
      discount_percentage: 30,
      is_active: true,
    });
    const fake = install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 24500, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(false);
    expect(res.issues?.map((x) => [x.product_id, x.new_price])).toEqual([
      [PERFUME, 35000],
      [ADDON, 10000],
    ]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("refuses a deeper discount than the merchant set", async () => {
    const fake = install(bumpTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 1000, 1)],
    });
    expect(res.success).toBe(false);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("ignores an inactive offer", async () => {
    const fake = install(bumpTables({ is_active: false }));
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(false);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("ignores another tenant's offer", async () => {
    const fake = install(bumpTables({ tenant_id: OTHER_TENANT }));
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(false);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("fails closed when the offers cannot be read", async () => {
    const fake = install(bumpTables(), ["product_order_bumps"]);
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(res.success).toBe(false);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("honours the merchant's fixed add-on price", async () => {
    const fake = install(bumpTables({ fixed_price: 6500 }));
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 6500, 1)],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items[1]).toMatchObject({ product_id: ADDON, price: 6500 });
  });

  it("marks the add-on line as taken in the order form, and counts it", async () => {
    const fake = install(bumpTables());
    await submitCheckout({
      tenantId: TENANT,
      customer,
      offerShown: BUMP,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(recordedOrder(fake)?.items[0]).not.toHaveProperty("offer");
    expect(recordedOrder(fake)?.items[1]).toMatchObject({
      offer: { source: "bump", id: BUMP, placement: "form" },
    });
    await flushAfter();
    expect((fake.tables.offer_events ?? []).map((e) => [e.placement, e.event, e.offer_id, e.price])).toEqual([
      ["form", "shown", BUMP, null],
      ["form", "taken", BUMP, 7000],
    ]);
  });

  it("counts the add-on box as shown when the shopper ordered without it", async () => {
    const fake = install(bumpTables());
    await submitCheckout({ tenantId: TENANT, customer, offerShown: BUMP, items: [line(PERFUME, 35000, 1)] });
    await flushAfter();
    expect((fake.tables.offer_events ?? []).map((e) => [e.event, e.offer_id])).toEqual([["shown", BUMP]]);
  });

  it("does not count a box the order could not have shown", async () => {
    const fake = install(bumpTables());
    // The bump hangs off PERFUME; this order holds only the add-on.
    await submitCheckout({ tenantId: TENANT, customer, offerShown: BUMP, items: [line(ADDON, 10000, 1)] });
    await flushAfter();
    expect(fake.tables.offer_events ?? []).toEqual([]);
  });

  it("gives no add-on price on the 9,000 plan", async () => {
    const t = bumpTables();
    t.tenants[0].plan = "starter";
    const fake = install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.issues).toEqual([{ product_id: ADDON, variant_id: null, reason: "price_changed", new_price: 10000 }]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("gives no add-on price while the merchant has paused offers", async () => {
    const t = bumpTables();
    t.tenants[0].offer_settings = { offers_paused: true };
    install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.issues?.[0]).toMatchObject({ product_id: ADDON, reason: "price_changed", new_price: 10000 });
  });
});

describe("P1-2: products sold by variant", () => {
  const SHIRT = "e1b2c3d4-e5f6-4789-ab12-cd34ef567890";
  function variantTables(variants: Row[]): Record<string, Row[]> {
    return baseTables({ products: [product(SHIRT, 25000)], product_variants: variants });
  }

  it.each([
    ["the merchant's switch", { storefront_sold_out: true, stock_quantity: 9 }],
    ["the shop's own number for the store at 0", { storefront_stock: 0, stock_quantity: 9 }],
  ])("refuses a product closed by %s, from a cart or page of before", async (_label, over) => {
    const fake = install(baseTables({ products: [product(SHIRT, 25000, over)] }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(SHIRT, 25000, 1)] });
    expect(res.issues).toEqual([{ product_id: SHIRT, variant_id: null, reason: "unavailable" }]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("still sells a product whose counted stock ran out", async () => {
    const fake = install(baseTables({ products: [product(SHIRT, 25000, { stock_quantity: 0 })] }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(SHIRT, 25000, 1)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)).toBeDefined();
  });

  it("refuses a variant-less line, which would buy the XL at the parent price", async () => {
    const fake = install(
      variantTables([{ id: "v-xl", tenant_id: TENANT, product_id: SHIRT, price: 32000, is_enabled: true }]),
    );
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(SHIRT, 25000, 1)] });
    expect(res.issues).toEqual([{ product_id: SHIRT, variant_id: null, reason: "unavailable" }]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("prices a line that names the variant from the variant row", async () => {
    const fake = install(
      variantTables([{ id: "v-xl", tenant_id: TENANT, product_id: SHIRT, price: 32000, is_enabled: true }]),
    );
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [{ ...line(SHIRT, 32000, 1), variant_id: "v-xl" }],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items[0]).toMatchObject({ variant_id: "v-xl", price: 32000 });
  });

  it("records the size as the store named it, never the shopper's text", async () => {
    const fake = install(
      variantTables([{ id: "v-xl", tenant_id: TENANT, product_id: SHIRT, name: "XL / أسود", price: 32000, is_enabled: true }]),
    );
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [{ ...line(SHIRT, 32000, 1), variant_id: "v-xl", variant_name: "S" }],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items[0]).toMatchObject({ variant_id: "v-xl", variant_name: "XL / أسود" });
  });

  it("refuses a disabled variant, and a variant-less line is fine once all are disabled", async () => {
    install(variantTables([{ id: "v-xl", tenant_id: TENANT, product_id: SHIRT, price: 32000, is_enabled: false }]));
    const viaVariant = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [{ ...line(SHIRT, 32000, 1), variant_id: "v-xl" }],
    });
    expect(viaVariant.issues?.[0]).toMatchObject({ reason: "unavailable" });
    const plain = await submitCheckout({ tenantId: TENANT, customer, items: [line(SHIRT, 25000, 1)] });
    expect(plain.success).toBe(true);
  });

  it("ignores another tenant's variant rows for the same product id", async () => {
    install(variantTables([{ id: "v-x", tenant_id: OTHER_TENANT, product_id: SHIRT, price: 1, is_enabled: true }]));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(SHIRT, 25000, 1)] });
    expect(res.success).toBe(true);
  });
});

describe("P2-1: stacked discounts", () => {
  const A = "a2b2c3d4-e5f6-4789-ab12-cd34ef567890";
  const B = "a3b2c3d4-e5f6-4789-ab12-cd34ef567890";

  it("never discount more than the subtotal, so the courier still collects delivery", async () => {
    // Coupon 30,000 and bundle 25,000 are each within the 40,000 subtotal,
    // but together they are 55,000: the old sum recorded a -10,000 total.
    const t = baseTables({ products: [product(A, 20000), product(B, 20000)] });
    t.tenants[0].store_config_v2 = {
      commerce: {
        shipping: { default_rate: { fee_iqd: 5000 } },
        discounts: [{ code: "BIG", kind: "fixed", value: 30000 }],
        bundles: [{ id: "pair", product_ids: [A, B], kind: "fixed", value: 25000 }],
      },
    };
    const fake = install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      couponCode: "BIG",
      items: [line(A, 20000, 1), line(B, 20000, 1)],
    });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.discount_amount).toBe(40000);
    expect(res.total).toBe(5000);
  });
});

describe("P2-3: an idempotent replay has no side effects", () => {
  const KEY = "retry-key-0001";
  const EXISTING = "33333333-3333-4333-8333-333333333333";

  function loyaltyTables(orders: Row[] = []): Record<string, Row[]> {
    const t = baseTables({ orders, customer_points: [{ tenant_id: TENANT, phone: "07701234567", balance: 5000 }] });
    t.tenants[0].store_config_v2 = {
      commerce: {
        shipping: { default_rate: { fee_iqd: 5000 } },
        loyalty: { enabled: true, earn_per_iqd: 0.001, redeem_value_iqd: 1, max_redeem_pct: 100 },
      },
    };
    return t;
  }
  const pointsCalls = (fake: ReturnType<typeof createFakeSupabase>) =>
    fake.rpcCalls.filter((c) => c.fn === "adjust_customer_points");

  it("a retry of an order that already exists earns and mints nothing", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const fake = createFakeSupabase(
      loyaltyTables([
        {
          id: EXISTING,
          order_id: "SH-0007",
          tenant_id: TENANT,
          idempotency_key: KEY,
          // Stored net of the discount: 35,000 of lines less 2,000.
          price: 33000,
          discount_amount: 2000,
          delivery_fee: 5000,
        },
      ]),
      { rpc: { create_storefront_order: () => ({ data: null, error: { message: "must not be called" } }) } },
    );
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      idempotencyKey: KEY,
      items: [line(PERFUME, 35000, 1)],
    });
    expect(res).toMatchObject({ success: true, orderId: EXISTING, orderNumber: "SH-0007", total: 38000 });
    expect(res.upsellToken).toBeUndefined();
    expect(pointsCalls(fake)).toEqual([]);
    expect(fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(false);
    vi.unstubAllEnvs();
  });

  // The order exists: nothing that closed since may tell the shopper it does not.
  it.each([
    ["the store pauses new orders", { restrictions: { blocks: { new_orders: true } }, status: "limited" }, {}],
    ["the delivery window closes", {}, { delivery: { date: "2020-01-01", window_id: "gone" } }],
  ])("a retry still finds its order after %s", async (_label, tenant, payload) => {
    const tables = loyaltyTables([{ id: EXISTING, order_id: "SH-0007", tenant_id: TENANT, idempotency_key: KEY, price: 35000, delivery_fee: 5000 }]);
    Object.assign(tables.tenants[0], tenant);
    install(tables);
    const order = { tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)], ...payload };
    expect(await submitCheckout({ ...order, idempotencyKey: KEY })).toMatchObject({ success: true, orderNumber: "SH-0007" });
    expect((await submitCheckout({ ...order, idempotencyKey: "another-key-0002" })).success).toBe(false);
  });

  it("another tenant's order with the same key is not a replay", async () => {
    const fake = createFakeSupabase(
      loyaltyTables([{ id: EXISTING, order_id: "X-1", tenant_id: OTHER_TENANT, idempotency_key: KEY, price: 1 }]),
      { rpc: { create_storefront_order: () => ({ data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-1" }, error: null }) } },
    );
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const res = await submitCheckout({ tenantId: TENANT, customer, idempotencyKey: KEY, items: [line(PERFUME, 35000, 1)] });
    expect(res.orderId).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("losing a concurrent race reports the existing order and earns nothing, when the RPC reports the replay", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const fake = createFakeSupabase(loyaltyTables(), {
      rpc: {
        create_storefront_order: () => ({
          data: { id: EXISTING, order_id: "SH-0007", price: 33000, discount_amount: 2000, delivery_fee: 5000, idempotent_replay: true },
          error: null,
        }),
      },
    });
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      idempotencyKey: KEY,
      items: [line(PERFUME, 35000, 1)],
    });
    expect(res).toMatchObject({ success: true, orderId: EXISTING, total: 38000 });
    expect(res.upsellToken).toBeUndefined();
    expect(pointsCalls(fake)).toEqual([]);
    vi.unstubAllEnvs();
  });
});

describe("post-purchase proof", () => {
  it("is minted only for the order this response created, under its tenant", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(verifyUpsellProof(res.upsellToken, "proof-root")).toMatchObject({
      tenantId: TENANT,
      orderId: "11111111-1111-4111-8111-111111111111",
    });
    vi.unstubAllEnvs();
  });

  it("is not minted for a rejected order", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(baseTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 1, 1)] });
    expect(res.upsellToken).toBeUndefined();
    vi.unstubAllEnvs();
  });

  const DEAL_PRODUCT = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";
  const deal = (over: Row = {}): Row => ({
    id: "e1b2c3d4-e5f6-4789-ab12-cd34ef567890",
    tenant_id: TENANT,
    offer_product_id: DEAL_PRODUCT,
    trigger_product_ids: [PERFUME],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    display_order: 0,
    look: "story",
    ...over,
  });

  /** Envoy-like: in stock, no variants, sold at 24,000 today. */
  const dealProduct = (over: Row = {}) => product(DEAL_PRODUCT, 24000, over);
  /** A store whose thank-you page shows the post-purchase offer section. */
  const withOfferSection = (tables: Record<string, Row[]>, enabled = true) => {
    tables.tenants[0].store_config_v2 = {
      ...(tables.tenants[0].store_config_v2 as Row),
      pages: [
        {
          page_id: "checkout_success",
          sections: [
            { id: "c1", type: "order_confirmation", enabled: true, base: {} },
            { id: "c2", type: "post_purchase_offer", enabled, base: {} },
          ],
        },
      ],
    };
    return tables;
  };
  const dealTables = (over: Record<string, Row[]> = {}) =>
    withOfferSection(
      baseTables({ products: [product(PERFUME, 35000), dealProduct()], post_purchase_offers: [deal()], ...over }),
    );
  const order = () => submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
  const queuedHold = () => vi.mocked(queueOrderConfirmation).mock.calls[0]?.[1];

  it("opens the thank-you page on the deal and holds WhatsApp until it closes", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const fake = install(dealTables());
    const res = await order();
    expect(res).toMatchObject({ success: true, dealPending: true });
    // Ten minutes, and 30 s for a last-second yes to land.
    expect(queuedHold()).toEqual({ holdSeconds: 10 * 60 + 30 });
    // The order keeps that clock, so a later edit on the Offers page cannot
    // split the deal from the held confirmation.
    expect(fake.writes.filter((w) => w.table === "orders" && w.op === "update").map((w) => w.payload)).toEqual([
      { offer_window_minutes: 10 },
    ]);
    vi.unstubAllEnvs();
  });

  it("opens no deal before its start date", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(dealTables({ post_purchase_offers: [deal({ starts_at: new Date(Date.now() + 86_400_000).toISOString() })] }));
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("saves no offer clock on an order no deal waits for", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const fake = install(dealTables({ post_purchase_offers: [] }));
    expect((await order()).success).toBe(true);
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    expect(fake.writes.some((w) => w.table === "orders" && w.op === "update")).toBe(false);
    vi.unstubAllEnvs();
  });

  it("holds WhatsApp for a short-card deal, without covering the receipt", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(dealTables({ post_purchase_offers: [deal({ look: "card" })] }));
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 10 * 60 + 30 });
    vi.unstubAllEnvs();
  });

  it("says nothing when the store's deal waits on another product, or is another store's", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(
      dealTables({
        post_purchase_offers: [
          deal({ trigger_product_ids: [DEAL_PRODUCT] }),
          deal({ id: "f1b2c3d4-e5f6-4789-ab12-cd34ef567890", tenant_id: OTHER_TENANT }),
        ],
      }),
    );
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it.each([
    ["marked sold out", { products: [product(PERFUME, 35000), dealProduct({ storefront_sold_out: true })] }],
    ["hidden", { products: [product(PERFUME, 35000), dealProduct({ is_visible: false })] }],
    ["sold by variant", { product_variants: [{ id: "v1", tenant_id: TENANT, product_id: DEAL_PRODUCT, price: 24000 }] }],
    ["not cheaper than today", { post_purchase_offers: [deal({ offer_price: 24000 })] }],
  ])("neither covers the page nor holds WhatsApp when the deal product is %s", async (_label, over) => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(dealTables(over));
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("holds nothing when the merchant switched the thank-you page's offer section off", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(
      withOfferSection(baseTables({ products: [product(PERFUME, 35000), dealProduct()], post_purchase_offers: [deal()] }), false),
    );
    const res = await order();
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("holds for a thank-you page without the section: the store adds it for shops with offers", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    install(baseTables({ products: [product(PERFUME, 35000), dealProduct()], post_purchase_offers: [deal()] }));
    const res = await order();
    expect(res.dealPending).toBe(true);
    expect(queuedHold()).toEqual({ holdSeconds: 10 * 60 + 30 });
    vi.unstubAllEnvs();
  });

  it.each([
    ["the 9,000 plan", (t: Record<string, Row[]>) => Object.assign(t.tenants[0], { plan: "starter" })],
    ["offers paused", (t: Record<string, Row[]>) => Object.assign(t.tenants[0], { offer_settings: { offers_paused: true } })],
  ])("neither covers the page nor holds WhatsApp on %s", async (_label, change) => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const t = dealTables();
    change(t);
    install(t);
    const res = await order();
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("holds nothing after the order form's add-on: one add-on per order", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const t = dealTables();
    t.products.push(product(ADDON, 10000));
    t.product_order_bumps = [
      { id: BUMP, tenant_id: TENANT, product_id: PERFUME, bump_product_id: ADDON, discount_percentage: 30, is_active: true },
    ];
    install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(ADDON, 7000, 1)],
    });
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("holds nothing on an order the COD risk check flagged", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const fake = createFakeSupabase(dealTables(), {
      rpc: {
        cod_risk_signals: () => ({
          data: { level: "high", value_tier: "newcomer", open_orders_24h: 0, duplicate_of_order_id: null, reasons: ["high_risk_customer"] },
          error: null,
        }),
        create_storefront_order: () => ({
          data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-0001" },
          error: null,
        }),
      },
    });
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    vi.unstubAllEnvs();
  });

  it("places the order anyway when the deals read fails, with no hint and no hold", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "proof-root");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    install(dealTables(), ["post_purchase_offers"]);
    const res = await order();
    expect(res.success).toBe(true);
    expect(res.dealPending).toBeUndefined();
    expect(queuedHold()).toEqual({ holdSeconds: 0 });
    error.mockRestore();
    vi.unstubAllEnvs();
  });
});

const GIFT = "c1b2c3d4-e5f6-4789-ab12-cd34ef567890";

function giftTables(giftOver: Row = {}, commerceOver: Row = {}): Record<string, Row[]> {
  const tables = baseTables({
    products: [product(PERFUME, 35000), product(GIFT, 12000, giftOver)],
  });
  tables.tenants[0].store_config_v2 = {
    commerce: {
      shipping: { default_rate: { fee_iqd: 5000 } },
      free_gift: { enabled: true, product_id: GIFT, threshold_iqd: 60000 },
      ...commerceOver,
    },
  };
  return tables;
}

describe("free gift", () => {
  it("is added by the server, at zero, once the paid subtotal reaches the threshold", async () => {
    const fake = install(giftTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    const order = recordedOrder(fake);
    expect(order?.items).toHaveLength(2);
    expect(order?.items[1]).toMatchObject({ product_id: GIFT, price: 0, quantity: 1 });
    // The gift adds nothing to what is collected.
    expect(order?.price).toBe(65000);
    expect(res.total).toBe(65000 + 5000);
  });

  it("is not added below the threshold", async () => {
    const fake = install(giftTables());
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items).toHaveLength(1);
  });

  it("cannot be claimed by posting it at zero", async () => {
    const fake = install(giftTables());
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 32500, 2), line(GIFT, 0, 1)],
    });
    expect(res.issues).toEqual([
      { product_id: GIFT, variant_id: null, reason: "price_changed", new_price: 12000 },
    ]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("is skipped, not failed, when the gift is Draft or marked out of stock", async () => {
    for (const over of [{ status: "draft" }, { storefront_sold_out: true }]) {
      const fake = install(giftTables(over));
      const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
      expect(res.success).toBe(true);
      expect(recordedOrder(fake)?.items).toHaveLength(1);
    }
  });

  it("is still added when its real stock count is 0 (the store keeps selling)", async () => {
    const fake = install(giftTables({ stock_quantity: 0 }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items).toHaveLength(2);
  });

  it("follows the storefront stock the merchant set, not the real count", async () => {
    // Real stock 0, shown as 12 on the store: the store offers it, so the gift is added.
    let fake = install(giftTables({ stock_quantity: 0, storefront_stock: 12 }));
    let res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items).toHaveLength(2);
    // Real stock 50, shown as out of stock: the store does not offer it.
    fake = install(giftTables({ stock_quantity: 50, storefront_stock: 0 }));
    res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items).toHaveLength(1);
  });

  it("does not complete a bundle the shopper never paid into", async () => {
    // A merchant bundle naming the gift product would otherwise complete the
    // moment the server appended the gift, and pay out 2,000 nobody earned.
    const fake = install(
      giftTables({}, { bundles: [{ id: "b", product_ids: [PERFUME, GIFT], kind: "fixed", value: 2000 }] }),
    );
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.discount_amount).toBe(0);
    expect(res.total).toBe(65000 + 5000);
  });
});

describe("line item snapshot", () => {
  // The orders page draws each line from the order's own items (photo from
  // image_url, chip colour from tag_color), the way every other source
  // snapshots them. A storefront line without them showed a blank box.
  it("records the product's photo and tag colour on every line, the gift included", async () => {
    const tables = giftTables({ image_url: "https://cdn.test/gift.webp", tag_color: "#0ea5e9" });
    tables.products[0] = { ...tables.products[0], image_url: "https://cdn.test/perfume.webp", tag_color: "#f97316" };
    const fake = install(tables);
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 32500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)?.items).toEqual([
      expect.objectContaining({ product_id: PERFUME, image_url: "https://cdn.test/perfume.webp", tag_color: "#f97316" }),
      expect.objectContaining({ product_id: GIFT, image_url: "https://cdn.test/gift.webp", tag_color: "#0ea5e9" }),
    ]);
  });

  it("leaves both out when the product has none", async () => {
    const fake = install(baseTables());
    await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    const item = recordedOrder(fake)?.items[0];
    expect(item).not.toHaveProperty("image_url");
    expect(item).not.toHaveProperty("tag_color");
  });
});

describe("price test", () => {
  const TEST = {
    id: "7e57e57e-0000-4000-8000-000000000001",
    product_id: PERFUME,
    arms: [
      { id: "a", price: 34750 },
      { id: "b", price: 29750 },
    ],
  };
  // One visitor key on each arm, found from the same hash the store uses.
  const keyOnArm = (armId: string): string => {
    for (let i = 0; ; i++) {
      const key = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      if (priceTestArmFor(TEST, key).id === armId) return key;
    }
  };

  it("charges each visitor the price of their arm and tags the order with it", async () => {
    for (const [armId, price] of [["a", 34750], ["b", 29750]] as const) {
      vi.clearAllMocks();
      const key = keyOnArm(armId);
      vi.mocked(runningPriceTestsFresh).mockResolvedValue([TEST]);
      vi.mocked(currentVisitorKey).mockResolvedValue(key);
      const fake = install(baseTables({ product_tiered_pricing: [] }));
      const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, price, 1)] });
      expect(res.success).toBe(true);
      expect(recordedOrder(fake)?.items[0]).toMatchObject({ product_id: PERFUME, price });
      await flushAfter();
      expect(fake.tables.price_test_visitors).toEqual([
        expect.objectContaining({ test_id: TEST.id, visitor_key: key, arm_id: armId, tenant_id: TENANT }),
      ]);
      expect(fake.tables.price_test_orders).toEqual([
        expect.objectContaining({ test_id: TEST.id, visitor_key: key, arm_id: armId, order_id: "11111111-1111-4111-8111-111111111111" }),
      ]);
    }
  });

  it("refuses the catalogue price from a visitor on a test arm and quotes theirs", async () => {
    vi.mocked(runningPriceTestsFresh).mockResolvedValue([TEST]);
    vi.mocked(currentVisitorKey).mockResolvedValue(keyOnArm("a"));
    const fake = install(baseTables({ product_tiered_pricing: [] }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(res.issues).toEqual([
      { product_id: PERFUME, variant_id: null, reason: "price_changed", new_price: 34750 },
    ]);
    expect(recordedOrder(fake)).toBeUndefined();
  });

  it("tags no order of a visitor who never saw the product", async () => {
    const OTHER = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
    vi.mocked(runningPriceTestsFresh).mockResolvedValue([TEST]);
    vi.mocked(currentVisitorKey).mockResolvedValue(keyOnArm("a"));
    const fake = install(baseTables({ products: [product(PERFUME, 35000), product(OTHER, 20000)], product_tiered_pricing: [] }));
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(OTHER, 20000, 1)] });
    expect(res.success).toBe(true);
    await flushAfter();
    expect(fake.tables.price_test_orders ?? []).toEqual([]);
  });

  it("tags no order without the product, even from a visitor who saw it", async () => {
    const OTHER = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
    const key = keyOnArm("b");
    vi.mocked(runningPriceTestsFresh).mockResolvedValue([TEST]);
    vi.mocked(currentVisitorKey).mockResolvedValue(key);
    const fake = install(
      baseTables({
        products: [product(PERFUME, 35000), product(OTHER, 20000)],
        product_tiered_pricing: [],
        price_test_visitors: [{ test_id: TEST.id, tenant_id: TENANT, visitor_key: key, arm_id: "b" }],
      }),
    );
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(OTHER, 20000, 1)] });
    expect(res.success).toBe(true);
    await flushAfter();
    expect(fake.tables.price_test_orders ?? []).toEqual([]);
  });
});

// =====================================================================
// The offer builder's offers: what the order is charged, and its marks
// =====================================================================
describe("offer builder offers at checkout", () => {
  // The price-test suite above leaves its running test in place.
  beforeEach(() => {
    vi.mocked(runningPriceTestsFresh).mockResolvedValue([]);
    vi.mocked(currentVisitorKey).mockResolvedValue(undefined);
  });
  const FUSION = "c1b2c3d4-e5f6-4789-ab12-cd34ef567890";
  const offerRow = (id: string, patch: Row): Row => ({
    id,
    tenant_id: TENANT,
    scope_kind: "store",
    group_id: null,
    product_ids: null,
    min_subtotal_iqd: null,
    min_pieces: null,
    governorates: null,
    reward_kind: "percent",
    reward_value: 10,
    is_active: true,
    combines: true,
    starts_at: null,
    ends_at: null,
    created_at: "2026-12-16T00:00:00Z",
    access: "auto",
    max_orders: null,
    show_left: false,
    ...patch,
  });
  const PLAIN = "0f000000-0000-4000-8000-000000000001";
  const FROM_60K = "0f000000-0000-4000-8000-000000000002";
  const FREE_DELIVERY = "0f000000-0000-4000-8000-000000000003";
  const tables = (offers: Row[]) =>
    baseTables({
      products: [product(PERFUME, 35000), product(FUSION, 40000)],
      product_tiered_pricing: [],
      offers,
    });

  it("takes a conditional offer off the order once the cart meets it", async () => {
    const fake = install(tables([offerRow(FROM_60K, { min_subtotal_iqd: 60000 })]));
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 35000, 1), line(FUSION, 40000, 1)],
    });
    expect(res.success).toBe(true);
    // 10% of 35,000 = 3,500 and of 40,000 = 4,000: 7,500 off 75,000.
    expect(recordedOrder(fake)).toMatchObject({ discount_amount: 7500, price: 67500, delivery_fee: 5000 });
    expect(recordedOrder(fake)?.items.map((i) => i.price)).toEqual([35000, 40000]);
    expect(recordedOrder(fake)?.offer_rows).toEqual([{ offer_id: FROM_60K, kind: "basket", saved_iqd: 7500 }]);
  });

  it("gives nothing below the amount, and marks nothing", async () => {
    const fake = install(tables([offerRow(FROM_60K, { min_subtotal_iqd: 60000 })]));
    await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 1)] });
    expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0, price: 35000 });
    expect(recordedOrder(fake)?.offer_rows).toBeUndefined();
  });

  it("marks a plain price offer and a delivery offer with what each saved", async () => {
    const fake = install(
      tables([
        offerRow(PLAIN, { scope_kind: "products", product_ids: [PERFUME] }),
        offerRow(FREE_DELIVERY, { reward_kind: "free_delivery", reward_value: null }),
      ]),
    );
    // 35,000 less 10% is 31,500: the product page showed it, the line pays it.
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 31500, 2)] });
    expect(res.success).toBe(true);
    expect(recordedOrder(fake)).toMatchObject({ price: 63000, delivery_fee: 0, discount_amount: 0 });
    expect(recordedOrder(fake)?.offer_rows).toEqual([
      { offer_id: PLAIN, kind: "price", saved_iqd: 7000 },
      { offer_id: FREE_DELIVERY, kind: "delivery", saved_iqd: 5000 },
    ]);
  });

  it("claims only what a plain offer saved over the quantity price it beat (audit OR-16)", async () => {
    const place = async (tierPrice: number, paid: number) => {
      const fake = install({
        ...tables([offerRow(PLAIN, { scope_kind: "products", product_ids: [PERFUME] })]),
        product_tiered_pricing: [
          { id: "t1", tenant_id: TENANT, product_id: PERFUME, variant_id: null, min_quantity: 2, max_quantity: null, price: tierPrice, is_active: true },
        ],
      });
      const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, paid, 2)] });
      expect(res.success).toBe(true);
      return (recordedOrder(fake)?.offer_rows ?? []).map((r) => r.saved_iqd);
    };
    // The offer sells at 31,500. A quantity price of 30,000 is lower: the offer saved nothing.
    expect(await place(30000, 30000)).toEqual([]);
    // Against a quantity price of 33,000 it saved 1,500 on each of two pieces.
    expect(await place(33000, 31500)).toEqual([3000]);
  });

  it("never takes the conditional offer off a piece already at an offer price", async () => {
    const fake = install(
      tables([
        offerRow(PLAIN, { scope_kind: "products", product_ids: [PERFUME] }),
        offerRow(FROM_60K, { min_subtotal_iqd: 60000 }),
      ]),
    );
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line(PERFUME, 31500, 1), line(FUSION, 40000, 1)],
    });
    expect(res.success).toBe(true);
    // Perfume (31,500) counts toward the 60,000; only Fusion gets the 10%.
    expect(recordedOrder(fake)).toMatchObject({ discount_amount: 4000, price: 67500 });
  });

  it("notes what the discount code itself took off, apart from the offer", async () => {
    const ORDER = "11111111-1111-4111-8111-111111111111"; // the row install() places
    const use = (over: Row): Row => ({ tenant_id: TENANT, order_id: ORDER, code_lower: "eid20", saved_iqd: null, ...over });
    const t = tables([offerRow(FROM_60K, { min_subtotal_iqd: 60000 })]);
    t.coupon_redemptions = [use({}), use({ tenant_id: OTHER_TENANT }), use({ order_id: "22222222-2222-4222-8222-222222222222" })];
    t.tenants[0].store_config_v2 = {
      commerce: {
        shipping: { default_rate: { fee_iqd: 5000 } },
        discounts: [{ code: "EID20", kind: "fixed", value: 3000 }],
      },
    };
    const fake = install(t);
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      couponCode: "eid20",
      items: [line(PERFUME, 35000, 1), line(FUSION, 40000, 1)],
    });
    expect(res.success).toBe(true);
    // 7,500 from the offer and 3,000 from the code, one sum on the order.
    expect(recordedOrder(fake)).toMatchObject({ discount_amount: 10500 });
    await flushAfter();
    expect(fake.tables.coupon_redemptions.map((r) => r.saved_iqd)).toEqual([3000, null, null]);
  });

  it("ignores another shop's offers", async () => {
    const fake = install(tables([offerRow(FROM_60K, { min_subtotal_iqd: 1, tenant_id: OTHER_TENANT })]));
    await submitCheckout({ tenantId: TENANT, customer, items: [line(PERFUME, 35000, 2)] });
    expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0, price: 70000 });
  });

  describe("a code or a link", () => {
    const CODE = "0c000000-0000-4000-8000-000000000001";
    const KEY_OFFER = "0f000000-0000-4000-8000-000000000009";
    const both = [line(PERFUME, 35000, 1), line(FUSION, 40000, 1)];
    /** The shop with SARA's code answering, and the shopper carrying it. */
    const withKey = (offer: Row | null, over: Row = {}, more: { offers?: Row[]; create?: Row } = {}) => {
      jar.sb_key = `${TENANT}.SARA`;
      return install(tables(more.offers ?? []), [], {
        store_offer_key: () => ({
          data: {
            code_id: CODE,
            code: "SARA",
            kind: "code",
            partner_name: "سارة",
            landing_slug: null,
            state: "live",
            left: null,
            offer: offer && offerRow(KEY_OFFER, offer),
            group_product_ids: null,
            ...over,
          },
          error: null,
        }),
        ...(more.create ? { create_storefront_order: () => ({ data: null, error: { message: "refused", ...more.create } }) } : {}),
      });
    };

    it("takes the code's offer off the order and says whose code it was", async () => {
      const fake = withKey({ reward_kind: "order_amount", reward_value: 5000 });
      expect((await submitCheckout({ tenantId: TENANT, customer, items: both })).success).toBe(true);
      expect(recordedOrder(fake)).toMatchObject({
        discount_amount: 5000,
        price: 70000,
        offer_key: { code_id: CODE, saved_iqd: 5000 },
        offer_rows: [{ offer_id: KEY_OFFER, kind: "basket", saved_iqd: 5000 }],
      });
      expect(fake.rpcCalls.find((c) => c.fn === "store_offer_key")?.args).toEqual({ _tenant_id: TENANT, _code: "SARA" });
    });

    it("counts a free delivery the code opened as its saving", async () => {
      const fake = withKey({ reward_kind: "free_delivery", reward_value: null });
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(fake)).toMatchObject({ delivery_fee: 0, discount_amount: 0, offer_key: { code_id: CODE, saved_iqd: 5000 } });
    });

    it("credits the creator with nothing taken off when the code opens no offer", async () => {
      const fake = withKey(null);
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0, price: 75000, offer_key: { code_id: CODE, saved_iqd: 0 } });
    });

    it("never adds an older typed coupon to the code's offer", async () => {
      const fake = withKey({ reward_kind: "order_amount", reward_value: 5000 });
      fake.tables.tenants[0].store_config_v2 = {
        commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, discounts: [{ code: "EID20", kind: "fixed", value: 3000 }] },
      };
      await submitCheckout({ tenantId: TENANT, customer, couponCode: "eid20", items: both });
      expect(recordedOrder(fake)).toMatchObject({ discount_amount: 3000, offer_key: { code_id: CODE, saved_iqd: 0 } });
    });

    it("ignores a code kept for another shop", async () => {
      const fake = withKey({ reward_kind: "order_amount", reward_value: 5000 });
      jar.sb_key = `${OTHER_TENANT}.SARA`;
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0, price: 75000 });
      expect(recordedOrder(fake)?.offer_key).toBeUndefined();
    });

    it("places nothing when the offer the page showed is over", async () => {
      const fake = withKey({ reward_kind: "order_amount", reward_value: 5000 }, { state: "ended" });
      const res = await submitCheckout({ tenantId: TENANT, customer, items: both, offersShown: [KEY_OFFER] });
      expect(res).toMatchObject({ success: false, offersChanged: true, dropOffers: { offerIds: [KEY_OFFER], key: false } });
      expect(recordedOrder(fake)).toBeUndefined();
    });

    it.each([
      ["OFFER_KEY_ENDED", undefined, { offerIds: [], key: true }],
      ["COUPON_USED_BY_PHONE", undefined, { offerIds: [], key: true }],
      ["OFFER_USED_BY_PHONE", KEY_OFFER, { offerIds: [KEY_OFFER], key: true }],
    ])("says why when the order lock refuses it: %s", async (hint, details, dropOffers) => {
      withKey({ reward_kind: "order_amount", reward_value: 5000 }, {}, { create: { hint, details } });
      const res = await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(res).toMatchObject({ success: false, offersChanged: true, dropOffers });
    });

    it("never reads an offer only a code opens as everyone's", async () => {
      const fake = install(tables([offerRow(KEY_OFFER, { access: "key" })]));
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0, price: 75000 });
    });

    it("stops an offer whose first orders are all taken", async () => {
      const row = offerRow(FROM_60K, { min_subtotal_iqd: 60000, max_orders: 100 });
      const left = (n: number) => ({ offers_left: () => ({ data: [{ offer_id: FROM_60K, orders_left: n }], error: null }) });
      const full = install(tables([row]), [], left(0));
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(full)).toMatchObject({ discount_amount: 0 });
      const open = install(tables([row]), [], left(1));
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(open)).toMatchObject({ discount_amount: 7500 });
    });

    it("does not give an offer this browser was refused again", async () => {
      jar.sb_off = FROM_60K;
      const fake = install(tables([offerRow(FROM_60K, { min_subtotal_iqd: 60000 })]));
      await submitCheckout({ tenantId: TENANT, customer, items: both });
      expect(recordedOrder(fake)).toMatchObject({ discount_amount: 0 });
    });
  });
});
