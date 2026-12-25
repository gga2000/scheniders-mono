import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckedBasket } from "@scheniders/shared/basket-link";
import { A, B, STORAGE, TENANT, CODE, basket, line, linkRow, product } from "./testing/basket-rows";
import { createFakeSupabase, type Row } from "./testing/fake-supabase";
import type { Tenant } from "./types";

const db = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: () => db.client }));
const getProductImages = vi.fn<(tenantId: string, productId: string) => Promise<string[]>>();
vi.mock("./queries", () => ({ getProductImages: (t: string, p: string) => getProductImages(t, p) }));

import { basketSchema } from "@scheniders/shared/basket-link";
import { agreedDay, basketLinkPicture, basketRecipient, readBasketLink } from "./basket-link";

/** The shop's database with one basket in it; answers the basket's code. */
function store(over: Row = {}, rows: { products?: Row[]; failing?: string[] } = {}) {
  db.client = createFakeSupabase(
    { basket_links: [linkRow(over)], products: rows.products ?? [product(A), product(B)], product_variants: [] },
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
    expect(link).toMatchObject({ sentBy: "noor", state: "ready", checked: { goods: 31_000, delivery: 5000, total: 36_000 } });
    expect(link?.checked.lines[0]).toMatchObject({ title: "انفوي بلو", state: "ready" });
  });
  it("finds nothing under another shop, an unknown code or a code nobody could be sent", async () => {
    const mine = store();
    expect(await readBasketLink("22222222-2222-4222-8222-222222222222", mine)).toBeNull();
    expect(await readBasketLink(TENANT, "zzzzzzzzzz")).toBeNull();
    expect(await readBasketLink(TENANT, "../../etc")).toBeNull();
  });
  it("says when its days are over and when an order was made from it, also one deleted since", async () => {
    expect((await readBasketLink(TENANT, store({ expires_at: new Date(Date.now() - 1000).toISOString() })))?.state).toBe("ended");
    expect(await readBasketLink(TENANT, store({ ordered_at: new Date().toISOString() }))).toMatchObject({ state: "ordered", orderId: null });
  });
  it("says when nothing in it is left", async () => {
    expect((await readBasketLink(TENANT, store({}, { products: [product(A, { stock_quantity: 0 })] })))?.state).toBe("gone");
  });
  it("fails rather than calling a product it could not read sold out", async () => {
    await expect(readBasketLink(TENANT, store({}, { failing: ["products"] }))).rejects.toThrow("products read failed");
  });
});

describe("what the team already knows", () => {
  const sent = (order: object) => basketSchema.parse(basket([line(A)], order));
  it("is each thing they typed that an order can use", () => {
    expect(basketRecipient(sent({}))).toEqual({ name: null, phone: null, address: null, governorate: null });
    expect(basketRecipient(sent({ customer_name: "زينب", phone: "0771 234 5678", governorate_code: "BAS", address_details: "العشار" }))).toEqual({
      name: "زينب", phone: "07712345678", address: "العشار", governorate: "BA",
    });
  });
  it("asks again for a number nobody can dial and for an address in no governorate", () => {
    expect(basketRecipient(sent({ phone: "0771 23", governorate_code: "XX", address_details: "العشار" }))).toMatchObject({ phone: null, address: null, governorate: null });
  });
  it("keeps the agreed day while it is ahead, by Baghdad's calendar", () => {
    const dec28 = sent({ scheduled_date: "2026-12-28" });
    expect(agreedDay(dec28, Date.parse("2026-12-27T20:59:00Z"))).toBe("2026-12-28");
    expect(agreedDay(dec28, Date.parse("2026-12-27T21:00:00Z"))).toBeNull();
    expect(agreedDay(sent({}), Date.now())).toBeNull();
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
  it("puts another photo of a lone product beside its first, not the first one uploaded again", async () => {
    const pictured = async (...gallery: string[]) => {
      getProductImages.mockResolvedValue(gallery.map((name) => `${STORAGE}/${name}.jpg`));
      const { photos } = await basketLinkPicture(shop, await checked(basket([line(A)])));
      return photos.map((url) => url.slice(STORAGE.length + 1));
    };
    expect(await pictured(A, "back", "box")).toEqual([`${A}.jpg`, "back.jpg"]);
    expect(await pictured("copy-of-the-first", "back", "box")).toEqual([`${A}.jpg`, "back.jpg"]);
    expect(await pictured("back")).toEqual([`${A}.jpg`, "back.jpg"]);
    expect(await pictured()).toEqual([`${A}.jpg`]);
  });
});
