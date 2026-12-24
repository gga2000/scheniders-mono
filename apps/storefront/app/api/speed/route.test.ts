import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { POST } from "./route";

const rpc = vi.fn(async () => ({ error: null }));
const ANDROID = "Mozilla/5.0 (Linux; Android 13) Chrome/120.0 Mobile Safari/537.36";
const load = { page: "product", first_view: 1401.7, main_view: 1500, ready: 3163, early_tap: true };
const post = (body: unknown, userAgent = ANDROID) =>
  POST(
    new Request("http://x/api/speed", {
      method: "POST",
      headers: { "user-agent": userAgent, "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  rpc.mockClear();
  vi.mocked(createSupabaseServiceClient).mockReturnValue({ rpc } as never);
});

describe("POST /api/speed", () => {
  it("counts a load by time step, with nothing about the shopper beside it", async () => {
    expect((await post({ ...load, visitor: "someone" })).status).toBe(204);
    expect(rpc.mock.calls).toEqual([
      [
        "record_store_speed",
        {
          _page: "product",
          _phone: "android",
          _steps: { first_view: 1500, main_view: 1500, ready: 3200, early_tap: 1 },
          _ip_key: "speed:ip:203.0.113.7",
        },
      ],
    ]);
  });

  it("refuses an impossible wait or page and skips crawlers", async () => {
    expect((await post({ ...load, ready: 90_000 })).status).toBe(400);
    expect((await post({ ...load, page: "admin" })).status).toBe(400);
    expect((await post(load, "Googlebot/2.1")).status).toBe(204);
    expect(rpc).not.toHaveBeenCalled();
  });
});
