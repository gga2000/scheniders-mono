import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// Kids template: gift wrap and the size the shopper picked.
// =====================================================================
// A wrapped line costs its goods price plus the store's own wrap price per
// unit, priced here and never by the browser. A store that does not wrap
// saves the line unwrapped at the goods price. The size saved is the
// variant the shopper sent, whatever size the store suggested.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/capi", () => ({ sendPurchaseCapi: vi.fn() }));
vi.mock("@/lib/draft-view", () => ({ isDraftViewRequest: vi.fn(async () => false) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: async () => null, countPlacedOrder: async () => undefined }));

import { submitCheckout } from "./checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const BLOCKS = "b10c0000-b5a6-4789-8f12-cd34ef567890";
const SHOES = "5a0e0000-b5a6-4789-8f12-cd34ef567890";
const SIZE_25 = "25252525-b5a6-4789-8f12-cd34ef567890";
const SIZE_28 = "28282828-b5a6-4789-8f12-cd34ef567890";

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
    category_id: null,
    box_slots: null,
    box_category_id: null,
    storefront_sold_out: false,
    ...over,
  };
}

function install(giftWrap: Row | undefined) {
  const fake = createFakeSupabase(
    {
      tenants: [
        {
          id: TENANT,
          status: "active",
          restrictions: null,
          store_config_v2: {
            commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, ...(giftWrap ? { gift_wrap: giftWrap } : {}) },
          },
        },
      ],
      products: [product(BLOCKS, 28000), product(SHOES, 24000)],
      product_variants: [
        { id: SIZE_25, product_id: SHOES, tenant_id: TENANT, name: "25", price: null, is_enabled: true },
        { id: SIZE_28, product_id: SHOES, tenant_id: TENANT, name: "28", price: null, is_enabled: true },
      ],
      product_tiered_pricing: [],
      product_order_bumps: [],
      abandoned_carts: [],
      orders: [],
    },
    {
      rpc: {
        create_storefront_order: () => ({
          data: { id: "11111111-1111-4111-8111-111111111111", order_id: "SH-0001" },
          error: null,
        }),
      },
    },
  );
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

const line = (over: Row = {}) => ({
  product_id: BLOCKS,
  variant_id: null,
  name: "مكعبات",
  variant_name: null,
  price: 28000,
  quantity: 1,
  ...over,
});

type OrderData = {
  items: Array<{ product_id: string; variant_id: string | null; variant_name: string | null; price: number; gift_wrap?: boolean; gift_wrap_price?: number }>;
  price: number;
};
const recorded = (fake: ReturnType<typeof install>) =>
  fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data as OrderData | undefined;

beforeEach(() => vi.clearAllMocks());

describe("gift wrap", () => {
  it("adds the store's wrap price per unit and saves the line wrapped", async () => {
    const fake = install({ enabled: true, price_iqd: 2000 });
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [line({ price: 30000, quantity: 2, gift_wrap: true }), line({ product_id: SHOES, variant_id: SIZE_25, price: 24000 })],
    });
    expect(res.success).toBe(true);
    const items = recorded(fake)?.items ?? [];
    expect(items[0]).toMatchObject({ price: 30000, gift_wrap: true, gift_wrap_price: 2000 });
    expect(items[1]?.gift_wrap).toBeUndefined();
    expect(recorded(fake)?.price).toBe(30000 * 2 + 24000);
  });

  it("never lets the browser price the wrap", async () => {
    const fake = install({ enabled: true, price_iqd: 2000 });
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line({ price: 28000, gift_wrap: true })] });
    expect(res.success).toBe(false);
    if (!res.success && "issues" in res) {
      expect(res.issues?.[0]).toMatchObject({ reason: "price_changed", new_price: 30000, line_key: "wrap" });
    }
    expect(fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(false);
  });

  it("takes the same product wrapped and unwrapped as two lines", async () => {
    const fake = install({ enabled: true, price_iqd: 2000 });
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line(), line({ price: 30000, gift_wrap: true })] });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.items).toHaveLength(2);
  });

  it("prices a wrap the store stopped offering as unwrapped, and saves no wrap", async () => {
    install(undefined);
    const stale = await submitCheckout({ tenantId: TENANT, customer, items: [line({ price: 30000, gift_wrap: true })] });
    expect(stale.success).toBe(false);
    if (!stale.success && "issues" in stale) expect(stale.issues?.[0]?.new_price).toBe(28000);
    const fake = install({ enabled: false, price_iqd: 2000 });
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line({ price: 28000, gift_wrap: true })] });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.items[0]?.gift_wrap).toBeUndefined();
  });
});

describe("the size the shopper picked", () => {
  it("saves the variant sent, named by the merchant", async () => {
    const fake = install(undefined);
    // The store suggested 25 for the age; the shopper picked 28.
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [line({ product_id: SHOES, variant_id: SIZE_28, price: 24000 })] });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.items[0]).toMatchObject({ variant_id: SIZE_28, variant_name: "28" });
  });
});
