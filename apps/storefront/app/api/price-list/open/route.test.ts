import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { priceListCookieValue } from "@scheniders/shared";
import { createFakeSupabase } from "@/lib/testing/fake-supabase";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { POST } from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const CODE = "a1b2c3d4e5f6";
const PHONE = "Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36";

function install(allowed = true) {
  const fake = createFakeSupabase({}, { rpc: { consume_rate_limit: () => ({ data: [{ allowed, remaining: 1, reset_at: new Date().toISOString() }], error: null }) } });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return () => fake.rpcCalls.filter((c) => c.fn === "count_price_list_open").map((c) => c.args);
}
const open = (body: unknown, userAgent = PHONE) =>
  POST(new NextRequest("http://x/api/price-list/open", { method: "POST", headers: { "user-agent": userAgent }, body: JSON.stringify(body) }));

beforeEach(() => vi.clearAllMocks());

describe("POST /api/price-list/open", () => {
  it("counts the opening and remembers the list on the phone", async () => {
    const counted = install();
    const res = await open({ tenant_id: TENANT, code: CODE });
    expect(res.status).toBe(204);
    expect(counted()).toEqual([{ _tenant_id: TENANT, _code: CODE }]);
    expect(res.cookies.get("sb_list")?.value).toBe(priceListCookieValue(TENANT, CODE));
  });

  it("does not count the chat app's own look at the link, or a flood", async () => {
    let counted = install();
    await open({ tenant_id: TENANT, code: CODE }, "WhatsApp/2.23 facebookexternalhit/1.1");
    expect(counted()).toEqual([]);
    counted = install(false);
    await open({ tenant_id: TENANT, code: CODE });
    expect(counted()).toEqual([]);
  });

  it("refuses anything that is not a list's code", async () => {
    install();
    expect((await open({ tenant_id: TENANT, code: "../x" })).status).toBe(400);
  });
});
