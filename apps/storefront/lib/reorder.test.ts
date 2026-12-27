import { beforeEach, describe, expect, it, vi } from "vitest";
import { signOrderPageToken, type NewOrderPageGrant } from "@scheniders/shared/order-page-token";
import { linePrices } from "./line-prices";
import { A, B, TENANT } from "./testing/basket-rows";
import { createFakeSupabase, type FakeSupabase, type Row } from "./testing/fake-supabase";
import { onShelf } from "./testing/group-rows";

const M = vi.hoisted(() => ({ client: null as unknown, cookie: "", opened: 0 }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (name === "fm_orders" && M.cookie ? { value: M.cookie } : undefined) }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: () => {
    M.opened++;
    return M.client;
  },
}));
vi.mock("@/lib/price-tests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/price-tests")>()),
  runningPriceTestsFresh: async () => [],
  currentVisitorKey: async () => undefined,
}));

import { lastOrder, orderToRepeat } from "./reorder";

const [FIRST, SECOND, THIRD] = [1, 2, 3].map((n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
const OTHER_SHOP = "22222222-2222-4222-8222-222222222222";
const SIZE = "f1111111-1111-4111-8111-111111111111";
const DAY = 24 * 60 * 60_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

const past = (id: string, over: Row = {}): Row & { id: string; status: string; created_at: string } => ({
  id, tenant_id: TENANT, status: "completed", created_at: ago(30), deleted_at: null, is_return: false, is_replacement: false, is_gift: false,
  items: [{ product_id: A, variant_id: null, name: "Envoy", price: 25_000, quantity: 2 }],
  customer_name: "زينب علي", phone: "07701234567", secondary_phone: null, governorate_code: "BGD", city: "بغداد", address_details: "الكرادة، قرب ساحة الحرية", ...over,
});
/** This phone's cookie, the last order first. */
const holds = (...grants: Partial<NewOrderPageGrant>[]) => {
  M.cookie = grants.map((grant) => signOrderPageToken({ tenantId: TENANT, orderId: FIRST, level: "full", placed: true, ...grant }, "key")).join(".");
};

let shop: FakeSupabase;
const tenant = () => ({ id: TENANT, store_config_v2: shop.tables.tenants[0].store_config_v2 }) as Parameters<typeof lastOrder>[0];
const last = () => lastOrder(tenant());

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  M.opened = 0;
  holds({});
  shop = createFakeSupabase({
    tenants: [{ id: TENANT, plan: "team", status: "active", store_config_v2: { commerce: { gift_wrap: { enabled: true, price_iqd: 2000 } } } }],
    products: [onShelf(A), onShelf(B, { display_name: "خير فيوجن", price: 20_000 })],
    product_variants: [],
    product_tiered_pricing: [],
    product_categories: [],
    orders: [past(FIRST)],
  });
  M.client = shop.client;
});

describe("which order is offered again", () => {
  const NOW = Date.parse("2026-12-25T12:00:00Z");
  const order = (id: string, days: number, status = "completed", over: object = {}) => ({
    id, status, created_at: new Date(NOW - days * DAY).toISOString(), is_return: false, is_replacement: false, is_gift: false, ...over,
  });
  const pick = (orders: ReturnType<typeof order>[], back: string[] = []) => orderToRepeat(orders, new Set(back), NOW)?.id ?? null;

  it("the newest that reached them", () => {
    expect(pick([order("old", 60), order("new", 20, "delivered"), order("older", 90)])).toBe("new");
    expect(pick([])).toBeNull();
  });

  it("none while they wait for one, and after a week also one the shop never marked", () => {
    expect(pick([order("old", 60), order("new", 2, "in_transit")])).toBeNull();
    expect(pick([order("new", 2, "new")])).toBeNull();
    expect(pick([order("new", 2, "delivered")])).toBe("new");
    expect(pick([order("old", 60), order("new", 8, "in_transit")])).toBe("new");
  });

  it("skips what never came or went back, a gift, a swap and a checkout left half way", () => {
    for (const status of ["cancelled", "rejected", "return_pending", "refund_delivered", "pending_checkout"]) {
      expect(pick([order("old", 60), order("new", 1, status)]), status).toBe("old");
    }
    for (const kind of ["is_return", "is_replacement", "is_gift"]) expect(pick([order("old", 60), order("new", 1, "delivered", { [kind]: true })]), kind).toBe("old");
    expect(pick([order("old", 60), order("new", 20)], ["new"])).toBe("old");
  });
});

describe("the last order of this phone", () => {
  it("comes with its pieces as they are today, and with whose it was", async () => {
    shop.tables.products[0].price = 29_750;
    shop.tables.products[0].storefront_stock = 4;
    expect(await last()).toEqual({
      lines: [
        {
          product_id: A, variant_id: null, quantity: 2, title: "انفوي بلو", variant: null, image: `https://cdn/${A}.jpg`, unit: null, unit_step: null,
          most: 4, base: 29_750, tiers: [], wrap: 0,
        },
      ],
      customer: { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة، قرب ساحة الحرية" },
    });
  });

  it("keeps the backup number, and an area the old checkout asked for on its own", async () => {
    Object.assign(shop.tables.orders[0], { secondary_phone: "07809876543", city: "المنصور", address_details: "شارع 14 رمضان" });
    expect((await last())?.customer).toMatchObject({ alt_phone: "07809876543", governorate_code: "BG", address_details: "المنصور، شارع 14 رمضان" });
  });

  it("says nothing of a customer the shop's team wrote", async () => {
    holds({ level: "view" });
    const found = await last();
    expect(found?.lines).toHaveLength(1);
    expect(found?.customer).toBeNull();
  });

  it("is nobody's on a phone that placed none here, and asks the database nothing", async () => {
    M.cookie = "";
    expect(await last()).toBeNull();
    // The shop's link opens an order's page; it does not make this phone the customer's.
    holds({ placed: false }, { tenantId: OTHER_SHOP });
    expect(await last()).toBeNull();
    holds({});
    // The first letter of the signature: its last one holds two bits that say nothing, so changing it can leave the note valid.
    M.cookie = M.cookie.replace(/[^~](?=[^~]*$)/, (c) => (c === "A" ? "B" : "A"));
    expect(await last()).toBeNull();
    expect(M.opened).toBe(0);
  });

  it("is read in its own shop only, and not once it was deleted", async () => {
    shop.tables.orders[0].tenant_id = OTHER_SHOP;
    expect(await last()).toBeNull();
    Object.assign(shop.tables.orders[0], { tenant_id: TENANT, deleted_at: ago(1) });
    expect(await last()).toBeNull();
  });

  it("gives way to an earlier one when the shop took it back, unless the refund was called off", async () => {
    holds({ orderId: SECOND }, { orderId: FIRST });
    shop.tables.orders.push(past(SECOND, { created_at: ago(20), items: [{ product_id: B, name: "Fusion", price: 20_000, quantity: 1 }] }));
    const back = past(THIRD, { is_return: true, original_order_id: SECOND, status: "refund_delivered", created_at: ago(15) });
    shop.tables.orders.push(back);
    expect((await last())?.lines[0].product_id).toBe(A);
    back.status = "cancelled";
    expect((await last())?.lines[0].product_id).toBe(B);
  });

  it("keeps what ran out or was deleted, so the page can say so, but not when nothing is left", async () => {
    const gone = `${"9".repeat(8)}-1111-4111-8111-111111111111`;
    shop.tables.orders[0].items = [
      { product_id: A, name: "Envoy", price: 25_000, quantity: 1 },
      { product_id: B, name: "Fusion", price: 20_000, quantity: 1 },
      { product_id: gone, name: "Khamrah", price: 30_000, quantity: 1, image_url: "https://cdn/then.jpg" },
    ];
    shop.tables.products[1].storefront_sold_out = true;
    expect((await last())?.lines.map((l) => [l.title, l.most, l.image])).toEqual([
      ["انفوي بلو", 100, `https://cdn/${A}.jpg`],
      ["خير فيوجن", 0, `https://cdn/${B}.jpg`],
      ["Khamrah", 0, "https://cdn/then.jpg"],
    ]);
    shop.tables.products[0].is_visible = false;
    expect(await last()).toBeNull();
  });

  it("adds up a piece bought twice, and leaves out the shop's gift and a line typed by hand", async () => {
    shop.tables.orders[0].items = [
      { product_id: A, name: "Envoy", price: 25_000, quantity: 1 },
      { product_id: A, name: "Envoy", price: 20_000, quantity: 2 },
      { product_id: B, name: "Fusion", price: 0, quantity: 1 },
      { name: "كيس هدية", price: 1000, quantity: 1 },
    ];
    expect((await last())?.lines.map((l) => [l.product_id, l.quantity])).toEqual([[A, 3]]);
    shop.tables.orders[0].items = null;
    expect(await last()).toBeNull();
  });

  it("keeps the size and the wrap, at what they cost today", async () => {
    shop.tables.products[0].image_url = null;
    shop.tables.product_variants.push({ id: SIZE, product_id: A, tenant_id: TENANT, name: "100 مل", price: 40_000, image_url: "https://cdn/size.jpg", is_enabled: true });
    shop.tables.product_tiered_pricing.push({ product_id: A, tenant_id: TENANT, min_quantity: 2, max_quantity: null, price: 35_000 });
    shop.tables.orders[0].items = [{ product_id: A, variant_id: SIZE, name: "Envoy", price: 25_000, quantity: 1, gift_wrap: true }];
    const found = await last();
    expect(found?.lines[0]).toMatchObject({ variant_id: SIZE, variant: "100 مل", image: "https://cdn/size.jpg", base: 40_000, wrap: 2000, gift_wrap: true });
    // The page counts it again as the shopper takes more.
    expect([1, 2].map((n) => linePrices(found?.lines ?? [], [n])[0])).toEqual([42_000, 37_000]);
  });

  it("is left out when it cannot be read: no page is about it", async () => {
    for (const table of ["orders", "products"]) {
      M.client = createFakeSupabase(shop.tables, { failingTables: [table] }).client;
      expect(await last(), table).toBeNull();
    }
  });
});
