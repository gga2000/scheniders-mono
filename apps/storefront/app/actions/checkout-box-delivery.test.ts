import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// Menu template: build-your-own boxes and the chosen delivery time.
// =====================================================================
// A box line is priced as its box product and saved only when it holds
// exactly the box's slots of live pieces from the box's own category. The
// delivery day and window are checked against the store's schedule at
// submit, so a window that closed while the shopper filled the form is
// refused, never saved.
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
const OTHER = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const PIECES = "c0c0c0c0-b5a6-4789-8f12-cd34ef567890";
const CAKES = "cacacaca-b5a6-4789-8f12-cd34ef567890";
const BOX = "b0b0b0b0-b5a6-4789-8f12-cd34ef567890";
const BAKLAVA = "baba0000-b5a6-4789-8f12-cd34ef567890";
const MAAMOUL = "aaaa0000-b5a6-4789-8f12-cd34ef567890";
const SOLD_OUT = "5050aaaa-b5a6-4789-8f12-cd34ef567890";
const CAKE = "cace0000-b5a6-4789-8f12-cd34ef567890";
const FOREIGN = "f0f0f0f0-b5a6-4789-8f12-cd34ef567890";
const GIFTS = "91f70000-b5a6-4789-8f12-cd34ef567890";
const GIFT_PIECE = "91f7aaaa-b5a6-4789-8f12-cd34ef567890";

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
    category_id: PIECES,
    box_slots: null,
    box_category_id: null,
    storefront_sold_out: false,
    ...over,
  };
}

const schedule = {
  enabled: true,
  windows: [{ id: "eve", days: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], from: "17:00", to: "20:00" }],
  same_day_cutoff: "14:00",
  days_ahead: 3,
};

function install() {
  const fake = createFakeSupabase(
    {
      tenants: [
        {
          id: TENANT,
          status: "active",
          restrictions: null,
          store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 3000 } }, delivery_schedule: schedule } },
        },
      ],
      products: [
        product(BOX, 15000, { name: "علبة 3 قطع", box_slots: 3, box_category_id: PIECES, category_id: null }),
        product(BAKLAVA, 2000, { short_name: "بقلاوة" }),
        product(MAAMOUL, 1500, { short_name: "معمول" }),
        product(SOLD_OUT, 1500, { storefront_sold_out: true }),
        product(CAKE, 30000, { category_id: CAKES }),
        product(FOREIGN, 1000, { tenant_id: OTHER }),
        product(GIFT_PIECE, 2500, { category_id: GIFTS, short_name: "ترافل" }),
      ],
      // The gift-box piece is filed under gifts first and the pieces
      // category as a second membership.
      product_categories: [{ tenant_id: TENANT, product_id: GIFT_PIECE, category_id: PIECES }],
      product_variants: [],
      product_tiered_pricing: [],
      product_order_bumps: [],
      abandoned_carts: [],
      orders: [{ id: "11111111-1111-4111-8111-111111111111", tenant_id: TENANT, scheduled_date: null }],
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

const boxLine = (pieces: string[], price = 15000) => ({
  product_id: BOX,
  variant_id: null,
  name: "علبة",
  variant_name: null,
  price,
  quantity: 1,
  box_pieces: pieces,
});

type OrderData = {
  items: Array<{ product_id: string; price: number; box_pieces?: Array<{ product_id: string; name: string }> }>;
  delivery_slot?: string;
};
const recorded = (fake: ReturnType<typeof install>) =>
  fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data as OrderData | undefined;

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("build-your-own box", () => {
  it("saves a full box at the box price, with the pieces named for the kitchen", async () => {
    const fake = install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA])] });
    expect(res.success).toBe(true);
    const item = recorded(fake)?.items[0];
    expect(item?.price).toBe(15000);
    expect(item?.box_pieces?.map((p) => p.name)).toEqual(["بقلاوة", "معمول", "بقلاوة"]);
  });

  it("takes two boxes with different contents as two lines", async () => {
    const fake = install();
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [boxLine([BAKLAVA, BAKLAVA, BAKLAVA]), boxLine([MAAMOUL, MAAMOUL, BAKLAVA])],
    });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.items).toHaveLength(2);
  });

  it("refuses a box that is not full, or an empty box sold as a plain line", async () => {
    install();
    const short = await submitCheckout({ tenantId: TENANT, customer, items: [boxLine([BAKLAVA, MAAMOUL])] });
    expect(short.success).toBe(false);
    const plain = await submitCheckout({
      tenantId: TENANT,
      customer,
      items: [{ product_id: BOX, variant_id: null, name: "علبة", variant_name: null, price: 15000, quantity: 1 }],
    });
    expect(plain.success).toBe(false);
  });

  it("refuses sold-out, foreign-category and other-store pieces, naming the box line", async () => {
    install();
    for (const bad of [SOLD_OUT, CAKE, FOREIGN]) {
      const res = await submitCheckout({ tenantId: TENANT, customer, items: [boxLine([BAKLAVA, MAAMOUL, bad])] });
      expect(res.success, bad).toBe(false);
      if (!res.success && "issues" in res) {
        expect(res.issues?.[0]?.line_key).toContain(`box:${BOX}:`);
      }
    }
  });

  it("takes a piece whose second category is the box's", async () => {
    const fake = install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [boxLine([BAKLAVA, GIFT_PIECE, BAKLAVA])] });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.items[0]?.box_pieces?.map((p) => p.name)).toEqual(["بقلاوة", "ترافل", "بقلاوة"]);
  });

  it("never lets the client price a box", async () => {
    install();
    const res = await submitCheckout({ tenantId: TENANT, customer, items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA], 1000)] });
    expect(res.success).toBe(false);
  });
});

describe("delivery day and window", () => {
  it("saves an open choice: the window on the order and the day after it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-29T10:00:00+03:00"));
    const fake = install();
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      delivery: { date: "2026-11-29", window_id: "eve" },
      items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA])],
    });
    expect(res.success).toBe(true);
    expect(recorded(fake)?.delivery_slot).toBe("17:00");
    // Saved by the order call itself: an order whose answer was lost keeps it.
    expect(recorded(fake)).toMatchObject({ on_create: { scheduled_date: "2026-11-29" } });
    expect(fake.writes.filter((w) => w.table === "orders")).toEqual([]);
  });

  it("refuses today after the cut-off", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-29T14:30:00+03:00"));
    const fake = install();
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      delivery: { date: "2026-11-29", window_id: "eve" },
      items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA])],
    });
    expect(res.success).toBe(false);
    expect(fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(false);
  });
});

describe("gift orders", () => {
  const gift = {
    message: "<b>كل سنة</b> وإنت بخير".padEnd(300, "ا"),
    anonymous: true,
    surprise: true,
    recipient_name: "سارة",
    recipient_phone: "0780 333 4444",
    payer: "recipient" as const,
  };

  it("keeps the sender as the customer and saves the card, the receiver and who pays", async () => {
    const fake = install();
    const res = await submitCheckout({ tenantId: TENANT, customer, gift, items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA])] });
    expect(res.success).toBe(true);
    // The order's own phone is the sender's: every confirmation goes there.
    const data = fake.rpcCalls.find((c) => c.fn === "create_storefront_order")?.args._order_data as {
      phone: string;
      on_create?: { gift?: Record<string, unknown> };
    };
    expect(data.phone).toBe("07701234567");
    const saved = data.on_create?.gift;
    expect(saved).toMatchObject({
      gift_anonymous: true,
      gift_surprise: true,
      recipient_name: "سارة",
      recipient_phone: "07803334444",
      payer: "recipient",
    });
    // Plain text, capped at 140 characters: markup stays literal for the
    // screens and the slip to escape.
    expect(Array.from(String(saved?.gift_message))).toHaveLength(140);
    expect(String(saved?.gift_message).startsWith("<b>كل سنة</b>")).toBe(true);
  });

  it("refuses a receiver number the courier cannot dial", async () => {
    const fake = install();
    const res = await submitCheckout({
      tenantId: TENANT,
      customer,
      gift: { ...gift, recipient_phone: "123" },
      items: [boxLine([BAKLAVA, MAAMOUL, BAKLAVA])],
    });
    expect(res.success).toBe(false);
    expect(fake.rpcCalls.some((c) => c.fn === "create_storefront_order")).toBe(false);
  });
});
