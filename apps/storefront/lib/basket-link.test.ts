import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckedBasket } from "@scheniders/shared/basket-link";
import { createFakeSupabase, type Row } from "./testing/fake-supabase";
import type { Tenant } from "./types";

const db = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => db.client }));
const getProductImages = vi.fn<(tenantId: string, productId: string) => Promise<string[]>>();
vi.mock("./queries", () => ({ getProductImages: (t: string, p: string) => getProductImages(t, p) }));

import { basketLinkPicture, readBasketLink } from "./basket-link";

const TENANT = "11111111-1111-4111-8111-111111111111";
const STORAGE = "https://project.supabase.co/storage/v1/object/public/product-images";
const [A, B] = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"];

const line = (product_id: string, over: object = {}) => ({
  product_id, variant_id: null, name: "انفوي", variant_name: null, price: 29_750, quantity: 1, follows_price: true, tracks_stock: true,
  open_box: false, note: null, unit: null, unit_step: null, image_url: null, tag_color: null, ...over,
});
const basket = (lines: object[], order: object = {}) => ({
  v: 1, lines, discount: 0, delivery_fee: 5000,
  order: {
    customer_name: null, phone: null, secondary_phone: null, governorate_code: null, address_details: null, notes: null, internal_notes: null,
    source: "whatsapp", payment_status: "cod", delivery_slot: null, is_gift: false, prime_district: null, scheduled_date: null, is_test: false, ...order,
  },
});
const product = (id: string, over: Row = {}): Row => ({
  id, tenant_id: TENANT, name: "Envoy", display_name: "انفوي بلو", price: "31000", image_url: `${STORAGE}/${id}.jpg`, is_archived: false,
  stock_quantity: 5, reserved_quantity: 0, open_box_quantity: 0, ...over,
});

const CODE = "sczc9qm4vw";
/** The shop's database with one basket in it; answers the basket's code. */
function store(over: Row = {}, rows: { products?: Row[]; failing?: string[] } = {}) {
  const link: Row = {
    id: "80f1a214-d5ba-40a6-b0ed-e4926247e1df", tenant_id: TENANT, code: CODE, basket: basket([line(A)]), created_by: "noor",
    expires_at: new Date(Date.now() + 60_000).toISOString(), order_id: null, ordered_at: null, ...over,
  };
  db.client = createFakeSupabase(
    { basket_links: [link], products: rows.products ?? [product(A), product(B)], product_variants: [] },
    { failingTables: rows.failing },
  ).client;
  return CODE;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  getProductImages.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe("readBasketLink", () => {
  it("prices the basket at today's price", async () => {
    const link = await readBasketLink(TENANT, store());
    expect(link).toMatchObject({ sentBy: "noor", ordered: false, ended: false, checked: { goods: 31_000, delivery: 5000, total: 36_000 } });
    expect(link?.checked.lines[0]).toMatchObject({ title: "انفوي بلو", state: "ready" });
  });
  it("finds nothing under another shop, an unknown code or a code nobody could be sent", async () => {
    const mine = store();
    expect(await readBasketLink("22222222-2222-4222-8222-222222222222", mine)).toBeNull();
    expect(await readBasketLink(TENANT, "zzzzzzzzzz")).toBeNull();
    expect(await readBasketLink(TENANT, "../../etc")).toBeNull();
  });
  it("says when its days are over and when an order was made from it, also one deleted since", async () => {
    expect((await readBasketLink(TENANT, store({ expires_at: new Date(Date.now() - 1000).toISOString() })))?.ended).toBe(true);
    expect(await readBasketLink(TENANT, store({ ordered_at: new Date().toISOString() }))).toMatchObject({ ordered: true, orderId: null });
  });
  it("fails rather than calling a product it could not read sold out", async () => {
    await expect(readBasketLink(TENANT, store({}, { failing: ["products"] }))).rejects.toThrow("products read failed");
  });
});

describe("basketLinkPicture", () => {
  const shop = { id: TENANT, business_name: "شنايدر", store_config: {}, store_config_v2: null } as unknown as Tenant;
  const checked = async (sent: object, products?: Row[]): Promise<CheckedBasket> => {
    const link = await readBasketLink(TENANT, store({ basket: sent }, { products }));
    if (!link) throw new Error("no link");
    return link.checked;
  };
  it("shows each product once and what the customer pays", async () => {
    const picture = await basketLinkPicture(shop, await checked(basket([line(A), line(A, { note: "كارت" }), line(B)])));
    expect(picture).toMatchObject({ photos: [`${STORAGE}/${A}.jpg`, `${STORAGE}/${B}.jpg`], products: 2, badge: { total: 98_000 }, locale: "ar" });
  });
  it("leaves out what sold out, and names no total on a paid basket or an empty one", async () => {
    const some = await basketLinkPicture(shop, await checked(basket([line(A), line(B)]), [product(A), product(B, { stock_quantity: 0 })]));
    expect(some).toMatchObject({ photos: [`${STORAGE}/${A}.jpg`], products: 1, badge: { total: 36_000 } });
    const none = await basketLinkPicture(shop, await checked(basket([line(A)]), [product(A, { stock_quantity: 0 })]));
    expect(none).toMatchObject({ photos: [`${STORAGE}/${A}.jpg`], badge: null });
    expect((await basketLinkPicture(shop, await checked(basket([line(A)], { payment_status: "prepaid" })))).badge).toBeNull();
  });
  it("puts a lone product's second photo beside its first", async () => {
    getProductImages.mockResolvedValue([`${STORAGE}/${A}.jpg`, `${STORAGE}/back.jpg`, `${STORAGE}/box.jpg`]);
    expect((await basketLinkPicture(shop, await checked(basket([line(A)])))).photos).toEqual([`${STORAGE}/${A}.jpg`, `${STORAGE}/back.jpg`]);
  });
});
