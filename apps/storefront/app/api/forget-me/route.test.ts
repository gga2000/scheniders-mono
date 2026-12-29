import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { creditCookieValue } from "@scheniders/shared";
import { readOrderPageCookie, signOrderPageToken } from "@scheniders/shared/order-page-token";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const CODE = "0123456789abcdef0123";
const M = vi.hoisted(() => ({ cookie: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (name === "fm_orders" && M.cookie ? { value: M.cookie } : undefined) }) }));

import { POST } from "./route";

const grant = (tenantId: string) => signOrderPageToken({ tenantId, orderId: "11111111-1111-4111-8111-111111111111", level: "full", placed: true }, "key");
const forget = (body: unknown, { credit = "", site = "same-origin" } = {}) =>
  POST(
    new NextRequest("http://x/api/forget-me", {
      method: "POST",
      headers: { "content-type": "application/json", host: "x", "sec-fetch-site": site, origin: site === "same-origin" ? "http://x" : "http://evil", ...(credit ? { cookie: `sb_credit=${credit}` } : {}) },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key");
  M.cookie = [grant(TENANT), grant(OTHER)].join(".");
});

describe("POST /api/forget-me", () => {
  it("takes this shop's orders, the greeting and the credit off the phone, and leaves another shop's", async () => {
    const res = await forget({ tenant_id: TENANT }, { credit: creditCookieValue(TENANT, CODE) });
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(readOrderPageCookie(res.cookies.get("fm_orders")?.value, "key").map((g) => g.tenantId)).toEqual([OTHER]);
    for (const name of ["sb_ordered", "sb_gov", "sb_credit"]) expect(res.cookies.get(name), name).toMatchObject({ value: "" });
  });

  it("keeps a credit another shop on the same address left", async () => {
    const res = await forget({ tenant_id: TENANT }, { credit: creditCookieValue(OTHER, CODE) });
    expect(res.cookies.get("sb_credit")).toBeUndefined();
  });

  it("answers only the store's own pages", async () => {
    expect((await forget({ tenant_id: TENANT }, { site: "cross-site" })).status).toBe(403);
    expect((await forget({ tenant_id: "nobody" })).status).toBe(400);
  });
});
