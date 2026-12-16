import { describe, it, expect, vi, beforeEach } from "vitest";

/*
 * 7 Dec, 00:10Z: Supabase stopped answering the storefront for about a
 * minute. The tenant read timed out, selectTenant turned the error into
 * `null`, and every route answered 404 "Store not found" for a live shop.
 * A failed lookup must fail; only a lookup that answers "no row" is "no
 * such store".
 */

type Answer = { data: unknown; error: { message: string; code?: string } | null };

const db = vi.hoisted(() => ({
  tenants: [] as Answer[],
  domains: [] as Answer[],
}));

// Next's data cache with the rule that matters: a callback that throws
// stores nothing, so the last good value survives.
// The shop has no live offers: this test is about the tenant read alone.
vi.mock("./store-offers", () => ({ withLiveOffers: async <T>(tenant: T) => tenant }));

const cacheStore = vi.hoisted(() => new Map<string, unknown>());
vi.mock("next/cache", () => ({
  unstable_cache:
    <T>(fn: () => Promise<T>, keyParts: string[]) =>
    async (): Promise<T> => {
      const key = keyParts.join("|");
      if (cacheStore.has(key)) return cacheStore.get(key) as T;
      const value = await fn();
      cacheStore.set(key, value);
      return value;
    },
}));

function query(answers: Answer[]) {
  const chain = {
    select: () => chain,
    in: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve(answers.shift() ?? { data: null, error: null }),
  };
  return chain;
}

vi.mock("./supabase/server", () => {
  const client = {
    from: (table: string) => query(table === "tenant_domains" ? db.domains : db.tenants),
  };
  return {
    createSupabaseServerClient: async () => client,
    createSupabasePublicClient: () => client,
    createSupabaseServiceClient: () => client,
  };
});
vi.mock("./draft-view", () => ({
  DRAFT_VIEW_COOKIE: "sb_draft_view",
  isDraftViewRequest: async () => false,
}));

const { getTenantBySlug, getTenantByCustomDomain, TenantLookupError } = await import("./tenant");

const TIMEOUT = { message: "TimeoutError: The operation was aborted due to timeout", code: "" };
const LIVE_SHOP = {
  id: "t-1",
  business_name: "Shop",
  slug: "shop",
  status: "active",
  store_config_v2: null,
};

beforeEach(() => {
  db.tenants = [];
  db.domains = [];
  cacheStore.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("store lookup that fails", () => {
  it("throws instead of saying the store does not exist", async () => {
    db.tenants.push({ data: null, error: TIMEOUT });
    await expect(getTenantBySlug("shop-timeout")).rejects.toBeInstanceOf(TenantLookupError);
  });

  it("is not cached: the next request reads again and finds the shop", async () => {
    db.tenants.push({ data: null, error: TIMEOUT });
    await expect(getTenantBySlug("shop-retry")).rejects.toThrow(/Store lookup failed/);

    db.tenants.push({ data: LIVE_SHOP, error: null });
    await expect(getTenantBySlug("shop-retry")).resolves.toMatchObject({ id: "t-1" });
  });

  it("a custom-domain lookup that fails throws too", async () => {
    db.domains.push({ data: null, error: TIMEOUT });
    await expect(getTenantByCustomDomain("shop.example")).rejects.toBeInstanceOf(TenantLookupError);
  });

  it("a store that really is not there is still null (404)", async () => {
    db.tenants.push({ data: null, error: null });
    await expect(getTenantBySlug("no-such-shop")).resolves.toBeNull();
  });
});
