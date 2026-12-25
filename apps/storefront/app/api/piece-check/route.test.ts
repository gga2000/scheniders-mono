import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "@/lib/testing/fake-supabase";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/price-tests", () => ({ currentVisitorKey: vi.fn() }));

import { POST } from "./route";
import { currentVisitorKey } from "@/lib/price-tests";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const CODE = "K7M2QX94TB";
const PHONE = "Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36";

function install({ allowed = true, visitor = "phone-1" as string | undefined } = {}) {
  vi.mocked(currentVisitorKey).mockResolvedValue(visitor);
  const fake = createFakeSupabase({}, { rpc: { consume_rate_limit: () => ({ data: [{ allowed, remaining: 1, reset_at: new Date().toISOString() }], error: null }) } });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return () => fake.rpcCalls.filter((c) => c.fn === "count_piece_check").map((c) => c.args);
}
const look = (body: unknown, userAgent = PHONE) =>
  POST(new NextRequest("http://x/api/piece-check", { method: "POST", headers: { "user-agent": userAgent, "x-forwarded-for": "10.0.0.7, 10.1.1.1" }, body: JSON.stringify(body) }));

beforeEach(() => vi.clearAllMocks());

describe("POST /api/piece-check", () => {
  it("counts the phone that looked, with the address the database limits it by", async () => {
    const counted = install();
    expect((await look({ tenant_id: TENANT, code: CODE })).status).toBe(204);
    expect(counted()).toEqual([{ _tenant_id: TENANT, _code: CODE, _visitor: "phone-1", _address: "10.0.0.7" }]);
  });

  it("does not count a chat's look at the link, a flood, or a phone it cannot tell apart", async () => {
    let counted = install();
    await look({ tenant_id: TENANT, code: CODE }, "WhatsApp/2.23 facebookexternalhit/1.1");
    expect(counted()).toEqual([]);
    counted = install({ allowed: false });
    await look({ tenant_id: TENANT, code: CODE });
    expect(counted()).toEqual([]);
    counted = install();
    vi.mocked(currentVisitorKey).mockResolvedValue(undefined);
    await look({ tenant_id: TENANT, code: CODE });
    expect(counted()).toEqual([]);
  });

  it("refuses a body that names no piece", async () => {
    install();
    expect((await look({ tenant_id: TENANT, code: " " })).status).toBe(400);
    expect((await look({ code: CODE })).status).toBe(400);
  });
});
