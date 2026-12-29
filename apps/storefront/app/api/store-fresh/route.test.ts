/**
 * The link a merchant opens their shop with right after changing its look:
 * the shop's cached copies go, at every address it has, and nobody without
 * the shop's own key can make that happen.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { signPreviewToken } from "@scheniders/shared/preview-token";

const TENANT_ID = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const SECRET = "test-preview-secret";

const db = vi.hoisted(() => ({
  domains: { data: [] as { domain: string }[] | null, error: null as { message: string } | null },
  asked: [] as [string, unknown][],
}));
const dropped = vi.hoisted(() => vi.fn());

vi.mock("next/cache", () => ({ revalidateTag: dropped, unstable_cache: (read: () => unknown) => read }));
vi.mock("@/lib/store-offers", () => ({ withLiveOffers: async <T>(tenant: T) => tenant }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          db.asked.push([`${table}.${column}`, value]);
          return query;
        },
        maybeSingle: async () => ({ data: db.asked.at(-1)?.[1] === "zahraa" ? { id: TENANT_ID, slug: "zahraa" } : null, error: null }),
        then: (done: (r: typeof db.domains) => unknown) => Promise.resolve(db.domains).then(done),
      };
      return query;
    },
  }),
}));

import { GET } from "./route";

const open = (params: Record<string, string>) =>
  GET(new NextRequest(`https://zahraa.usefermi.com/api/store-fresh?${new URLSearchParams(params)}`));
const keyOf = (tenant_id: string) => signPreviewToken({ tenant_id }, SECRET, 600);

beforeEach(() => {
  vi.stubEnv("PREVIEW_TOKEN_SECRET", SECRET);
  db.domains = { data: [{ domain: "zahraa.com" }, { domain: "www.zahraa.com" }], error: null };
  db.asked = [];
  dropped.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("opening a shop right after its look changed", () => {
  it("drops its cached copy at every address it has, then lands on the page", async () => {
    const res = await open({ tenant: "zahraa", token: keyOf(TENANT_ID), to: "/products?x=1" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://zahraa.usefermi.com/products?x=1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(dropped.mock.calls).toEqual([
      ["storefront-tenant-zahraa", { expire: 0 }],
      ["storefront-tenant-domain-zahraa.com", { expire: 0 }],
      ["storefront-tenant-domain-www.zahraa.com", { expire: 0 }],
    ]);
    // This shop's own, checked addresses only.
    expect(db.asked.slice(-2)).toEqual([["tenant_domains.tenant_id", TENANT_ID], ["tenant_domains.verified", true]]);
  });

  it("still opens the shop when its domains can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.domains = { data: null, error: { message: "timeout" } };
    const res = await open({ tenant: "zahraa", token: keyOf(TENANT_ID) });
    expect(res.status).toBe(303);
    expect(dropped.mock.calls).toEqual([["storefront-tenant-zahraa", { expire: 0 }]]);
  });

  it("never leads off the shop's address", async () => {
    const res = await open({ tenant: "zahraa", token: keyOf(TENANT_ID), to: "https://evil.example/x" });
    expect(res.headers.get("location")).toBe("https://zahraa.usefermi.com/");
  });

  it.each([
    ["another shop's key", { tenant: "zahraa", token: keyOf("a1b2c3d4-e5f6-4789-ab12-cd34ef567890") }, 401],
    ["a shop that is not there", { tenant: "nobody", token: keyOf(TENANT_ID) }, 401],
    ["no key", { tenant: "zahraa" }, 400],
  ])("does nothing for %s", async (_, params, status) => {
    expect((await open(params)).status).toBe(status);
    expect(dropped).not.toHaveBeenCalled();
  });
});
