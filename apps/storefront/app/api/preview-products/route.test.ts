// The canvas reads a freshly picked product with the preview's own token: the
// shop is the one the token was made for, and a missing or foreign token reads
// nothing.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const read = vi.fn(async (_tenant: string, keys: string[], _opts: object) => keys.map((id) => ({ id })));
vi.mock("@/lib/queries", () => ({ listProductsByKeys: (tenant: string, keys: string[], opts: object) => read(tenant, keys, opts) }));
vi.mock("@/lib/preview-tenant", () => ({ resolvePreviewTenant: async (key: string) => (key === "shop" ? { id: "t1" } : null) }));
vi.mock("@/lib/preview-access", () => ({ canPreviewDraft: (token: string, tenant: string) => token === `for-${tenant}` }));

const { GET } = await import("./route");
const ask = (query: string) => GET(new NextRequest(`http://shop.localhost:3001/api/preview-products?${query}`));

beforeEach(() => {
  read.mockClear();
});

describe("GET /api/preview-products", () => {
  it("gives the shop's own products with their stars and details", async () => {
    const res = await ask("tenant=shop&token=for-t1&key=p30&key=%D8%B9%D8%B7%D8%B1");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ products: [{ id: "p30" }, { id: "عطر" }] });
    expect(read).toHaveBeenCalledWith("t1", ["p30", "عطر"], { withReviews: true, withAttributes: true });
  });

  it("refuses another shop's token, an unknown shop and an empty ask", async () => {
    expect((await ask("tenant=shop&token=for-t2&key=p30")).status).toBe(401);
    expect((await ask("tenant=nobody&token=for-t1&key=p30")).status).toBe(401);
    expect((await ask("tenant=shop&token=for-t1")).status).toBe(400);
    expect((await ask("tenant=shop&key=p30")).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });
});
