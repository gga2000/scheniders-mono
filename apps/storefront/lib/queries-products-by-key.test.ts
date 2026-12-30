// The products a merchant picked by hand, read by id or by the slug in a
// link: only this shop's, only what shoppers can see, and nothing is asked of
// the database when nothing was picked.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type Row } from "@/lib/testing/fake-supabase";

const T = "tenant-a";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, over: Row = {}): Row => ({
  id: id(n),
  tenant_id: T,
  slug: `product-${n}`,
  name: `منتج ${n}`,
  price: 20_000,
  is_visible: true,
  status: "active",
  is_archived: false,
  is_supply: false,
  ...over,
});

const state = vi.hoisted(() => ({ client: null as unknown, reads: 0 }));
vi.mock("./cached-read", () => ({
  cachedRead: (_key: unknown, _opts: unknown, read: (health: unknown) => unknown) => {
    state.reads += 1;
    return read({});
  },
}));
vi.mock("./supabase/server", () => ({ createSupabasePublicClient: () => state.client }));
vi.mock("./photo-tests", () => ({
  withVisitorPhotos: async (_tenant: string, products: unknown[]) => products,
  withVisitorStrip: async (_tenant: string, _product: string, images: string[]) => images,
}));
vi.mock("./price-tests", () => ({ withVisitorPrices: async <P>(_tenantId: string, products: P) => products }));
vi.mock("./store-offers", () => ({ withOfferPrices: async <P>(_tenantId: string, products: P) => products }));

const { listProductsByKeys } = await import("./queries");
const found = async (keys: string[]) => (await listProductsByKeys(T, keys)).map((p) => p.name).sort();

beforeEach(() => {
  state.reads = 0;
  state.client = createFakeSupabase({
    products: [
      row(1),
      row(2, { slug: "عطر-العود" }),
      row(3, { is_visible: false }),
      row(4, { status: "draft" }),
      row(5, { is_archived: true }),
      row(6, { is_supply: true }),
      row(7, { tenant_id: "tenant-b" }),
    ],
    product_reviews: [
      { product_id: id(1), status: "approved", rating: 5 },
      { product_id: id(1), status: "approved", rating: 4 },
    ],
  }).client;
});

describe("listProductsByKeys", () => {
  it("finds a product by its id and by its slug", async () => {
    expect(await found([id(1), "عطر-العود"])).toEqual(["منتج 1", "منتج 2"]);
  });

  it("leaves out what shoppers cannot see and another shop's products", async () => {
    expect(await found([1, 3, 4, 5, 6, 7].map(id))).toEqual(["منتج 1"]);
    expect(await found(["product-7"])).toEqual([]);
  });

  it("reads nothing when nothing is named", async () => {
    expect(await found([])).toEqual([]);
    expect(state.reads).toBe(0);
  });

  it("brings the stars only when asked", async () => {
    expect((await listProductsByKeys(T, [id(1)]))[0].review_count).toBeUndefined();
    expect((await listProductsByKeys(T, [id(1)], { withReviews: true }))[0]).toMatchObject({ review_count: 2, avg_rating: 4.5 });
  });
});
