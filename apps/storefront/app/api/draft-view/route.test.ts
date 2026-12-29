/**
 * The link that opens a shop as only its merchant sees it: the draft at the
 * shop's own address, and the look being tried on at its "try-" address.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { signPreviewToken } from "@scheniders/shared/preview-token";

const TENANT_ID = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const SECRET = "test-preview-secret";
const asked = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tenant", () => ({
  DRAFT_VIEW_COOKIE: "sb_draft_view",
  getTenantForPreview: async (slug: string) => {
    asked(slug);
    return slug === "zahraa" ? { id: TENANT_ID, slug } : null;
  },
}));

import { GET } from "./route";

const open = (host: string, params: Record<string, string>) =>
  GET(new NextRequest(`https://${host}/api/draft-view?${new URLSearchParams(params)}`));
const key = () => signPreviewToken({ tenant_id: TENANT_ID }, SECRET, 600);

beforeEach(() => {
  vi.stubEnv("PREVIEW_TOKEN_SECRET", SECRET);
  asked.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("opening a shop as only its merchant sees it", () => {
  it.each([
    ["zahraa.usefermi.com", "zahraa"],
    ["try-zahraa.usefermi.com", "try-zahraa"],
  ])("lets the holder of the shop's key in at %s, on that address alone", async (host, tenant) => {
    const res = await open(host, { tenant, token: key(), to: "/products" });
    expect(asked).toHaveBeenCalledWith("zahraa");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`https://${host}/products`);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("sb_draft_view=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie.toLowerCase()).not.toContain("domain=");
  });

  it("turns away a key of another shop, and an address no shop has", async () => {
    const other = signPreviewToken({ tenant_id: "a1b2c3d4-e5f6-4789-ab12-cd34ef567890" }, SECRET, 600);
    expect((await open("try-zahraa.usefermi.com", { tenant: "try-zahraa", token: other })).status).toBe(401);
    expect((await open("try-nobody.usefermi.com", { tenant: "try-nobody", token: key() })).status).toBe(401);
  });
});
