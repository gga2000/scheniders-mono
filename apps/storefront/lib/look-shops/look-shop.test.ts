/**
 * The preview shops: every look can be opened as a full shop, that shop is
 * complete in the code, and none of the store's loaders asks the database
 * for it.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lookShopSlug } from "@scheniders/shared/look-shop";

const asked = vi.hoisted(() => vi.fn((what: string): never => { throw new Error(`the database was asked for ${what}`); }));
vi.mock("next/cache", () => ({ unstable_cache: <T>(read: () => Promise<T>) => read }));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => null }),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));
vi.mock("@/lib/supabase/server", () => {
  const client = () => ({ from: asked, rpc: asked });
  return { createSupabasePublicClient: client, createSupabaseServerClient: async () => client(), createSupabaseServiceClient: client };
});

import * as queries from "@/lib/queries";
import { liveStoreExamples } from "@/lib/example-products";
import { storeOffersOn } from "@/lib/offer-gate";
import { liveOffers } from "@/lib/store-offers";
import { getTenantBySlug } from "@/lib/tenant";
import { isLookShopId, lookChoiceUrl, lookShopById, lookShopBySlug, sampleCartOf, type LookShop } from "./look-shop";
import lookNames from "./shops/index.json";

const REAL_SHOP = "7f3c1a52-0b6e-4d1f-9a48-2c5d8e90b713";

async function shopOf(lookId: string): Promise<LookShop> {
  const shop = await lookShopBySlug(lookShopSlug(lookId));
  if (!shop) throw new Error(`no preview shop for ${lookId}`);
  return shop;
}

/** A photo that ships with the storefront is in its public folder. */
const isMissingFile = (url: string) => url.startsWith("/") && !existsSync(path.resolve(__dirname, "../../public", `.${url}`));

beforeEach(() => {
  asked.mockClear();
});

describe.each(Object.keys(lookNames))("the preview shop of %s", (lookId) => {
  it("is a full shop: a name, categories, goods and every photo", async () => {
    const shop = await shopOf(lookId);
    expect(shop.tenant.business_name).toBeTruthy();
    expect(shop.categories.length).toBeGreaterThan(0);
    for (const c of shop.categories) expect(shop.productIdsByCategory[c.id].length, c.slug).toBeGreaterThan(0);
    const photos = shop.products.flatMap((p) => [p.image_url, ...(p.gallery_urls ?? [])]).filter((url) => url !== null && url !== undefined);
    expect(photos.length).toBeGreaterThanOrEqual(shop.products.length);
    expect(photos.filter(isMissingFile)).toEqual([]);
  });

  it("gives every row its own id, one the database cannot make", async () => {
    const shop = await shopOf(lookId);
    const ids = [
      shop.tenant.id,
      ...shop.categories.map((c) => c.id),
      ...shop.products.map((p) => p.id),
      ...[...shop.variants.values()].flat().map((v) => v.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("answers every loader of the store without the database", async () => {
    const { tenant, products, categories, productIdsByCategory, reviews } = await shopOf(lookId);
    const [first, second] = products;
    expect(await getTenantBySlug(lookShopSlug(lookId))).toBe(tenant);
    expect((await queries.listProducts(tenant.id, { limit: 2 })).map((p) => p.id)).toEqual(products.slice(0, 2).map((p) => p.id));
    expect((await queries.getProductBySlug(tenant.id, first.slug ?? first.id))?.id).toBe(first.id);
    // A pick on a page names a product by its id, or by its slug from a link.
    expect((await queries.listProductsByKeys(tenant.id, [second.slug ?? second.id, first.id])).map((p) => p.id)).toEqual([first.id, second.id]);
    expect((await queries.listCategories(tenant.id)).map((c) => c.id)).toEqual(categories.map((c) => c.id));
    expect((await queries.getCategoryBySlug(tenant.id, categories[0].slug))?.id).toBe(categories[0].id);
    expect((await queries.listProductsInCategory(tenant.id, categories[0].id)).length).toBeGreaterThan(0);
    expect((await queries.listCategoryCovers(tenant.id))[categories[0].id]).toEqual({
      count: productIdsByCategory[categories[0].id].length,
      image: expect.stringMatching(/^\/example-products\//),
    });
    expect(await queries.storeProductCount(tenant.id)).toBe(products.length);
    // A look's examples may bring what their buyers wrote; nothing else is ever read.
    expect(await queries.listApprovedReviews(tenant.id, first.id)).toEqual(reviews.get(first.id) ?? []);
    expect(await queries.getTenantPublicStats(tenant.id)).toBeNull();
    // Its goods are chosen for it: no example fills it up further.
    expect(await liveStoreExamples(tenant)).toEqual([]);
    expect(await storeOffersOn(tenant.id)).toBe(false);
    expect((await liveOffers(tenant.id)).rules).toEqual([]);
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("telling a preview shop from a real one", () => {
  it("knows a real shop at once, with nothing to wait for", () => {
    expect(isLookShopId(REAL_SHOP)).toBe(false);
    expect(lookShopById(REAL_SHOP)).toBeNull();
  });

  it("has no shop at a look that does not exist, and asks no database about it", async () => {
    expect(await getTenantBySlug("preview-no-such-look")).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it("leads back to where the merchant app offers the look", () => {
    expect(lookChoiceUrl("t2_volt")).toMatch(/\/store\/looks\?look=t2_volt$/);
    expect(lookChoiceUrl("t2_volt", "mine")).toMatch(/\/store\/looks\?look=t2_volt&shop=mine$/);
  });
});

describe("the cart of a visitor who jumps to it", () => {
  it("holds two goods, one of them in a size or colour when it has any", async () => {
    const cart = sampleCartOf((await shopOf("t1_boxes")).products);
    expect(cart).toHaveLength(2);
    expect(cart[0].variant_id).toBeTruthy();
    expect(cart[0].quantity).toBe(1);
  });

  it("stays empty in a salon, whose services are booked", async () => {
    expect(sampleCartOf((await shopOf("booking")).products)).toEqual([]);
  });
});
