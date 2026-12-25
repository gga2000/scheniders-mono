import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "@/lib/testing/fake-supabase";
import { flushAfter } from "@/lib/testing/after-tasks";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/route-guards", () => ({ requireStoreTenant: vi.fn(async () => ({ id: "f1e2d3c4-b5a6-4789-8f12-cd34ef567890" })) }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: () => "1.2.3.4", consumeRateLimit: vi.fn(async () => ({ allowed: true })) }));

import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { proxy } from "../../../../../proxy";
import { GET } from "./route";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const VISITOR = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";

function setup(data: unknown) {
  const fake = createFakeSupabase({ offer_code_visits: [] }, { rpc: { store_offer_key: () => ({ data, error: null }) } });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}
const open = (code: string, { ua = PHONE, query = "", base = "", cookie = `sb_vid=${VISITOR}` } = {}) =>
  GET(
    new NextRequest(`https://shop.example/o/${code}${query}`, {
      headers: { "user-agent": ua, cookie, "x-store-base": base },
    }),
    { params: Promise.resolve({ tenant: "shop", code }) },
  );
const live = {
  code_id: "0c000000-0000-4000-8000-000000000001",
  code: "SARA",
  kind: "code",
  partner_name: "سارة",
  landing_slug: "envoy",
  state: "live",
  left: null,
  offer: null,
  group_product_ids: null,
};

beforeEach(() => vi.clearAllMocks());

describe("a code's link", () => {
  it("remembers the code, opens its product with the ad's parameters, and counts the visitor", async () => {
    const fake = setup(live);
    const res = await open("sara", { query: "?fbclid=x1" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/products/envoy?fbclid=x1");
    expect(res.cookies.get("sb_key")?.value).toBe(`${TENANT}.SARA`);
    await flushAfter();
    expect(fake.tables.offer_code_visits).toMatchObject([{ code_id: live.code_id, visitor: VISITOR, tenant_id: TENANT }]);
  });
  it("counts someone who meets the store through this link", async () => {
    const fake = setup(live);
    const host = "shop.localhost:3001";
    const first = proxy(new NextRequest(`https://${host}/o/SARA`, { headers: { host } }));
    await open("SARA", { cookie: first.headers.get("x-middleware-request-cookie") ?? "" });
    await flushAfter();
    expect(fake.tables.offer_code_visits).toMatchObject([{ code_id: live.code_id, visitor: first.cookies.get("sb_vid")?.value }]);
  });
  it("opens the home page when the link names no product, under a path-mode base too", async () => {
    setup({ ...live, landing_slug: null });
    expect((await open("SARA")).headers.get("location")).toBe("/");
    expect((await open("SARA", { base: "/s/shop" })).headers.get("location")).toBe("/s/shop");
  });
  it("opens the store without a code when there is no such code", async () => {
    setup(null);
    const res = await open("NOPE");
    expect(res.headers.get("location")).toBe("/");
    expect(res.cookies.get("sb_key")).toBeUndefined();
  });
  it("does not count link previews as visitors", async () => {
    const fake = setup(live);
    await open("SARA", { ua: "facebookexternalhit/1.1" });
    await flushAfter();
    expect(fake.tables.offer_code_visits).toEqual([]);
  });
});
