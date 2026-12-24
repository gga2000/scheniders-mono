import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  row: { order_id: "o1" } as { order_id: string } | null,
  update: null as Record<string, unknown> | null,
  filters: [] as [string, unknown][],
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => {
        const query = {
          eq: (column: string, value: unknown) => (state.filters.push([column, value]), query),
          gt: (column: string, value: unknown) => (state.filters.push([column, value]), query),
          select: async () => {
            if (state.row) state.update = values;
            return { data: state.row ? [state.row] : [], error: null };
          },
        };
        return query;
      },
    }),
  }),
}));
const consumeRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", () => ({ clientIp: () => "1.2.3.4", consumeRateLimit }));

import { POST } from "./route";

const TOKEN = "abcdefghijklmnopqrstuvwxyz012345";
const post = (body: unknown) => POST(new Request("http://x/api/orders/address", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  state.row = { order_id: "o1" };
  state.update = null;
  state.filters = [];
  consumeRateLimit.mockReset().mockResolvedValue({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
});

describe("POST /api/orders/address", () => {
  it("keeps the customer's address and pin on the link's own row, while it is open", async () => {
    const res = await post({ token: TOKEN, address: "  الحلة، حي الجامعة  ", pin: { lat: 32.48, lng: 44.42 } });
    expect(res.status).toBe(200);
    expect(state.update).toMatchObject({ address: "الحلة، حي الجامعة", lat: 32.48, lng: 44.42 });
    expect(state.filters.map(([column]) => column)).toEqual(["token", "expires_at"]);
  });

  it("says the link is over when no open link has the token", async () => {
    state.row = null;
    expect((await post({ token: TOKEN, address: "بغداد الكرادة", pin: null })).status).toBe(404);
  });

  it.each([
    ["a short address", { token: TOKEN, address: "هنا", pin: null }],
    ["a pin outside Iraq", { token: TOKEN, address: "بغداد الكرادة", pin: { lat: 0, lng: 0 } }],
    ["a made-up token", { token: "x,or=1", address: "بغداد الكرادة", pin: null }],
    ["an address too long to keep", { token: TOKEN, address: "ا".repeat(401), pin: null }],
  ])("refuses %s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(state.update).toBeNull();
  });

  it("stops after too many tries, and never hands the limiter a working link", async () => {
    consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 60 });
    const res = await post({ token: TOKEN, address: "بغداد الكرادة", pin: null });
    expect(res.status).toBe(429);
    expect(state.update).toBeNull();
    expect(JSON.stringify(consumeRateLimit.mock.calls)).not.toContain(TOKEN);
  });
});
