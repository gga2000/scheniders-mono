import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageConfig, StoreConfigV2 } from "@scheniders/shared";
import type { Product } from "@scheniders/sections";

const queries = vi.hoisted(() => ({ listAdProductIds: vi.fn(), listProductsByKeys: vi.fn(), listProductQuestions: vi.fn() }));
vi.mock("@/lib/queries", () => queries);

import { findingFor } from "./finding";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product = (n: number, stock = 5) => ({ id: id(n), name: `منتج ${n}`, price: 10_000, stock_quantity: stock, reserved_quantity: 0 }) as Product;
const page = (...types: string[]) => ({ page_id: "home", sections: types.map((type) => ({ id: type, type, enabled: true, base: {} })) }) as unknown as PageConfig;
const v2 = {} as StoreConfigV2;
const ids = (list: readonly { id: string }[] | undefined) => (list ?? []).map((p) => p.id);

beforeEach(() => {
  queries.listProductsByKeys.mockResolvedValue([]);
  queries.listAdProductIds.mockResolvedValue([]);
});

describe("findingFor", () => {
  const home = (seen: number[]) =>
    findingFor({
      tenantId: "t",
      v2,
      page: page("ad_products", "seen_lately"),
      products: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => product(n)),
      seenCookie: seen.map(id).join("."),
    });

  it("shows a product once when the shopper opened the one in the ad", async () => {
    queries.listAdProductIds.mockResolvedValue([id(2)]);
    const { ads, seen } = await home([2, 3]);
    expect(ids(ads)).toEqual([id(2)]);
    expect(ids(seen)).toEqual([id(3)]);
  });

  it("still fills the seen shelf after that", async () => {
    queries.listAdProductIds.mockResolvedValue([id(1)]);
    expect(ids((await home([1, 2, 3, 4, 5, 6, 7])).seen)).toEqual([2, 3, 4, 5, 6, 7].map(id));
  });

  it("leaves out what can no longer be bought and the product on the page", async () => {
    const { seen } = await findingFor({
      tenantId: "t",
      v2,
      page: page("seen_lately"),
      products: [product(1), product(2, 0), product(3)],
      productId: id(3),
      seenCookie: [1, 2, 3].map(id).join("."),
    });
    expect(ids(seen)).toEqual([id(1)]);
  });
});
