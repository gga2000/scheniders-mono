import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * A product or category read that failed was taken for an answer: the
 * product page said "page not found", a product sold by size showed as sold
 * out, the catalogue looked empty. A failed read must fail; only a read that
 * answers "no row" is "no such product".
 */

type Answer = { data: unknown; error: { message: string; code?: string } | null; count?: number };

/** Answers per table, taken in order; a table with none left answers "nothing". */
const db = vi.hoisted(() => ({ answers: new Map<string, unknown[]>(), reads: [] as string[] }));

// Next's data cache with the rules that matter: a callback that throws stores
// nothing, and a stale entry is served while a background refresh runs.
const cacheStore = vi.hoisted(() => new Map<string, unknown>());
const refreshes = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("next/cache", () => ({
  unstable_cache:
    <T>(fn: () => Promise<T>, keyParts: string[]) =>
    async (): Promise<T> => {
      const key = keyParts.join("|");
      const refresh = async () => {
        const value = await fn();
        cacheStore.set(key, value);
        return value;
      };
      if (!cacheStore.has(key)) return refresh();
      const stale = cacheStore.get(key) as T;
      refreshes.push(refresh().catch(() => stale));
      return stale;
    },
}));

function query(table: string) {
  db.reads.push(table);
  const answer = () => (db.answers.get(table)?.shift() as Answer | undefined) ?? { data: null, error: null, count: 0 };
  const chain: Record<string, unknown> = {};
  for (const step of ["select", "eq", "in", "is", "not", "or", "order", "limit", "range", "returns", "maybeSingle"]) {
    chain[step] = () => chain;
  }
  chain.then = (resolve: (value: Answer) => unknown) => Promise.resolve(answer()).then(resolve);
  return chain;
}

vi.mock("./supabase/server", () => ({ createSupabasePublicClient: () => ({ from: query }) }));
vi.mock("./photo-tests", () => ({
  withVisitorPhotos: async (_tenant: string, products: unknown[]) => products,
  withVisitorStrip: async (_tenant: string, _product: string, images: string[]) => images,
}));
vi.mock("./price-tests", () => ({ withVisitorPrices: async (_tenant: string, products: unknown[]) => products }));
vi.mock("./store-offers", () => ({ withOfferPrices: async (_tenant: string, products: unknown[]) => products }));

const notFound = vi.hoisted(() => vi.fn(() => { throw new Error("404"); }));
vi.mock("next/navigation", () => ({ notFound, permanentRedirect: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => ({ get: () => null }) }));
const SHOP = { id: "t-1", status: "active", store_config_v2: null };
vi.mock("./tenant", () => ({ getTenantBySlug: async () => SHOP, getTenantByCustomDomain: async () => SHOP }));
vi.mock("./slug-redirect", () => ({ resolveRenamedSlug: async () => null }));
vi.mock("./redirects", () => ({ enforceRedirect: async () => {} }));

const { CatalogLookupError, optionalPart } = await import("./catalog-lookup");
const queries = await import("./queries");
const { requireCategory, requireProduct } = await import("./route-guards");

const TIMEOUT = { message: "canceling statement due to statement timeout", code: "57014" };
const failed: Answer = { data: null, error: TIMEOUT };
const PRODUCT = { id: "p-1", tenant_id: "t-1", name: "Envoy", slug: "envoy", price: 25_000 };
const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  db.answers.clear();
  db.reads.length = 0;
  cacheStore.clear();
  refreshes.length = 0;
  notFound.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a catalogue read that fails", () => {
  it.each([
    ["product by slug", "products", () => queries.getProductBySlug("t-1", "a")],
    ["listing", "products", () => queries.listProducts("t-1", { limit: 1 })],
    ["product count", "products", () => queries.storeProductCount("t-a")],
    ["variants", "product_variants", () => queries.getProductVariants("t-1", "p-a")],
    ["category", "categories", () => queries.getCategoryBySlug("t-1", "a")],
    ["category listing", "product_categories", () => queries.listProductsInCategory("t-1", "c-a")],
  ])("%s: throws instead of answering empty", async (_name, table, read) => {
    db.answers.set(table, [failed]);
    await expect(read()).rejects.toBeInstanceOf(CatalogLookupError);
    expect(cacheStore.size).toBe(0);
  });

  it("the read by id, after no product had that slug, throws too", async () => {
    db.answers.set("products", [{ data: null, error: null }, failed]);
    await expect(queries.getProductBySlug("t-1", PRODUCT_ID)).rejects.toBeInstanceOf(CatalogLookupError);
  });

  it("the product page fails instead of answering 404, and the next request finds the product", async () => {
    db.answers.set("products", [failed]);
    await expect(requireProduct("shop", "envoy")).rejects.toBeInstanceOf(CatalogLookupError);
    expect(notFound).not.toHaveBeenCalled();

    db.answers.set("products", [{ data: PRODUCT, error: null }]);
    await expect(requireProduct("shop", "envoy")).resolves.toMatchObject({ product: { id: "p-1" } });
  });

  it("the category page fails instead of answering 404", async () => {
    db.answers.set("categories", [failed]);
    await expect(requireCategory("shop", "perfume")).rejects.toBeInstanceOf(CatalogLookupError);
    expect(notFound).not.toHaveBeenCalled();
  });

  it("a cached copy keeps being served while its refresh fails", async () => {
    db.answers.set("products", [{ data: PRODUCT, error: null }]);
    await queries.getProductBySlug("t-1", "kept");
    db.answers.set("products", [failed, failed]);
    await expect(queries.getProductBySlug("t-1", "kept")).resolves.toMatchObject({ id: "p-1" });
    await Promise.all(refreshes);
    await expect(queries.getProductBySlug("t-1", "kept")).resolves.toMatchObject({ id: "p-1" });
  });

  it("the parts a page can do without are left out, and the page keeps its product", async () => {
    db.answers.set("products", [{ data: PRODUCT, error: null }]);
    for (const table of ["product_reviews", "product_attribute_defs", "product_tiered_pricing", "product_order_bumps", "product_images", "categories"]) {
      db.answers.set(table, [failed]);
    }
    await expect(queries.getProductBySlug("t-2", "envoy")).resolves.toMatchObject({ id: "p-1" });
    await expect(queries.getProductImages("t-2", "p-1")).resolves.toEqual([]);
    await expect(queries.listCategories("t-2")).resolves.toEqual([]);
    db.answers.set("products", [failed]);
    await expect(optionalPart(queries.listProducts("t-2", { limit: 24 }), [])).resolves.toEqual([]);
  });

  it("the sitemap's categories are not optional: a short list would read as the whole store", async () => {
    db.answers.set("categories", [failed]);
    await expect(queries.readCategories("t-3")).rejects.toBeInstanceOf(CatalogLookupError);
  });
});

describe("a catalogue read that answers", () => {
  it("a product and a category that really are not there are still 404", async () => {
    await expect(requireProduct("shop", "gone")).rejects.toThrow("404");
    await expect(requireCategory("shop", "gone")).rejects.toThrow("404");
    expect(notFound).toHaveBeenCalledTimes(2);
  });

  it("costs the reads it always did", async () => {
    db.answers.set("products", [{ data: PRODUCT, error: null }]);
    await queries.getProductBySlug("t-1", "same-cost");
    expect(db.reads.filter((table) => table === "products")).toHaveLength(1);
  });

  it("an error that is not a failed read is never hidden", async () => {
    await expect(optionalPart(Promise.reject(new Error("a bug")), [])).rejects.toThrow("a bug");
  });
});
