import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushAfter } from "@/lib/testing/after-tasks";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// Piece 1: the instant WhatsApp confirmation is queued for an order THIS
// call created, and for a replayed order whose confirmation never ran. A
// replay already confirmed, a test order (draft view, or the owner's own
// number), a failed insert and a priced-out cart queue nothing.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("@/lib/order-confirmation-queue", () => ({ queueOrderConfirmation: vi.fn() }));
// The checkout rate limit has its own suite (checkout-rate-limit.test.ts).
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { isDraftViewRequest } from "@/lib/draft-view";
import { queueOrderConfirmation } from "@/lib/order-confirmation-queue";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PERFUME = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const CREATED = "11111111-1111-4111-8111-111111111111";
const EXISTING = "22222222-2222-4222-8222-222222222222";
const KEY = "idem-key-0001";

type RpcResult = { data: unknown; error: { message: string } | null };

function tables(orders: Row[]): Record<string, Row[]> {
  return {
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
        stock_quantity: 50,
        reserved_quantity: 0,
      },
    ],
    product_variants: [],
    product_tiered_pricing: [],
    product_order_bumps: [],
    abandoned_carts: [],
    orders,
  };
}

function install(opts: { orders?: Row[]; createOrder?: () => RpcResult } = {}) {
  const fake = createFakeSupabase(tables(opts.orders ?? []), {
    rpc: {
      create_storefront_order:
        opts.createOrder ??
        (() => ({
          data: { id: CREATED, order_id: "SH-0001", price: 35000, discount_amount: 0, delivery_fee: 5000 },
          error: null,
        })),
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
  address_details: "Karrada",
};

function line(price = 35000) {
  return { product_id: PERFUME, variant_id: null, name: "client name", variant_name: null, price, quantity: 1 };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isDraftViewRequest).mockResolvedValue(false);
});

describe("submitCheckout queues the instant WhatsApp confirmation", () => {
  it("for the order it just created, by id and tenant", async () => {
    install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line()] });
    expect(res.success).toBe(true);
    expect(queueOrderConfirmation).toHaveBeenCalledTimes(1);
    expect(queueOrderConfirmation).toHaveBeenCalledWith({ id: CREATED, tenantId: TENANT }, { holdSeconds: 0 });
  });

  it("for a first submit carrying an idempotency key", async () => {
    install();
    const res = await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
    expect(res.success).toBe(true);
    expect(queueOrderConfirmation).toHaveBeenCalledWith({ id: CREATED, tenantId: TENANT }, { holdSeconds: 0 });
  });

  const SAVED = {
    id: EXISTING,
    tenant_id: TENANT,
    order_id: "SH-0007",
    price: 35000,
    discount_amount: 0,
    delivery_fee: 5000,
    status: "new",
    is_test: false,
    confirmation_dispatched_at: null,
  };

  // A6: the first try saved the order and died before its follow-ups. The
  // platform claims confirmation_dispatched_at before it sends, so asking
  // again can never send twice.
  it("for a saved order whose confirmation never ran, however the retry finds it", async () => {
    install({ orders: [{ ...SAVED, idempotency_key: KEY }] });
    await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
    await flushAfter();
    expect(vi.mocked(queueOrderConfirmation).mock.calls.map((c) => c[0])).toEqual([{ id: EXISTING, tenantId: TENANT }]);

    for (const mark of [{ idempotent_replay: true }, { idempotent_replay: true, duplicate_guard: true }]) {
      vi.mocked(queueOrderConfirmation).mockClear();
      install({ createOrder: () => ({ data: { ...SAVED, ...mark }, error: null }) });
      await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
      await flushAfter();
      expect(vi.mocked(queueOrderConfirmation).mock.calls.map((c) => c[0])).toEqual([{ id: EXISTING, tenantId: TENANT }]);
    }
  });

  it.each([
    ["was already sent", { confirmation_dispatched_at: "2026-12-24T10:00:00Z" }],
    ["belongs to a test order", { is_test: true }],
    ["is moot: staff already moved the order on", { status: "confirmed" }],
  ])("never for a replay whose confirmation %s", async (_why, patch) => {
    install({ orders: [{ ...SAVED, ...patch, idempotency_key: KEY }] });
    const res = await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
    await flushAfter();
    expect(res).toMatchObject({ success: true, orderId: EXISTING, replayed: true });
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("never for a replay the pre-lookup answers", async () => {
    const fake = install({
      orders: [{ ...SAVED, idempotency_key: KEY, confirmation_dispatched_at: "2026-12-24T10:00:00Z" }],
    });
    const res = await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
    expect(res).toMatchObject({ success: true, orderId: EXISTING, replayed: true });
    expect(fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(false);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("never for a concurrent replay the RPC reports", async () => {
    install({
      createOrder: () => ({
        data: {
          id: EXISTING,
          order_id: "SH-0007",
          price: 35000,
          discount_amount: 0,
          delivery_fee: 5000,
          idempotent_replay: true,
        },
        error: null,
      }),
    });
    const res = await submitCheckout({ tenantId: TENANT, idempotencyKey: KEY, customer, items: [line()] });
    expect(res).toMatchObject({ success: true, orderId: EXISTING, replayed: true });
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("never for a draft-view test order", async () => {
    vi.mocked(isDraftViewRequest).mockResolvedValue(true);
    const fake = install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line()] });
    expect(res.success).toBe(true);
    expect(fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data).toMatchObject({
      on_create: { is_test: true },
    });
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it.each(["07701234567", "+964 770 123 4567"])("never for the owner's own order, a test by its number (%s)", async (own) => {
    const fake = install();
    fake.tables.tenants[0].contact_phone = own;
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line()] });
    expect(res).toMatchObject({ success: true, orderId: CREATED });
    expect(fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data).toMatchObject({
      on_create: { is_test: true },
      risk_metadata: { own_number: true },
    });
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("and a shopper of a shop with another number stays a real order", async () => {
    const fake = install();
    fake.tables.tenants[0].contact_phone = "07701234568";
    await submitCheckout({ tenantId: TENANT, customer, items: [line()] });
    const sent = fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data as Row;
    expect(sent.on_create).toBeUndefined();
    expect(sent.risk_metadata).not.toMatchObject({ own_number: true });
    expect(queueOrderConfirmation).toHaveBeenCalledTimes(1);
  });

  it("never when the insert fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    install({ createOrder: () => ({ data: null, error: { message: "insert failed" } }) });
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line()] });
    expect(res.success).toBe(false);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });

  it("never when the server rejects the prices", async () => {
    install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(1)] });
    expect(res.success).toBe(false);
    expect(queueOrderConfirmation).not.toHaveBeenCalled();
  });
});
