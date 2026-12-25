import { beforeEach, describe, expect, it, vi } from "vitest";

const VISITOR = "11111111-1111-4111-8111-111111111111";
const jar = vi.hoisted(() => ({ visitor: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (jar.visitor ? { value: jar.visitor } : undefined) }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { POST } from "./route";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const visit = { tenant_id: TENANT, page: "home", visit: true, reached: ["a", "b"], tapped: ["b"] };
const rpc = vi.fn(async () => ({ error: null }));
const post = (body: unknown, userAgent = "Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36") =>
  POST(
    new Request("http://x/api/blocks", {
      method: "POST",
      headers: { "user-agent": userAgent, "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jar.visitor = VISITOR;
  rpc.mockClear();
  vi.mocked(createSupabaseServiceClient).mockReturnValue({ rpc } as never);
});

describe("POST /api/blocks", () => {
  it("adds the visit's blocks, the visitor only as a limit", async () => {
    expect((await post(visit)).status).toBe(204);
    expect(rpc.mock.calls).toEqual([
      [
        "record_storefront_blocks",
        {
          _tenant_id: TENANT,
          _page: "home",
          _visit: true,
          _reached: ["a", "b"],
          _tapped: ["b"],
          _visitor_limit_key: `blocks:visitor:${TENANT}:${VISITOR}`,
          _ip_key: "blocks:ip:203.0.113.7",
        },
      ],
    ]);
  });

  it("refuses a malformed body and skips crawlers and visitors without a key", async () => {
    expect((await post({ ...visit, tenant_id: "x" })).status).toBe(400);
    expect((await post({ ...visit, reached: Array(81).fill("a") })).status).toBe(400);
    expect((await post(visit, "Googlebot/2.1")).status).toBe(204);
    jar.visitor = undefined;
    expect((await post(visit)).status).toBe(204);
    expect(rpc).not.toHaveBeenCalled();
  });
});
