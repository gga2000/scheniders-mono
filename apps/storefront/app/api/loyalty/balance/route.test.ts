import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: vi.fn(),
}));

import * as route from "./route";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { phoneBucket } from "@/lib/rate-limit";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const OTHER_TENANT = "0e0e0e0e-b5a6-4789-8f12-cd34ef567890";
const PHONE = "07701234567";
const ORDER_NUMBER = "4260910007";

type RpcHandler = (args: Row) => { data: unknown; error: { message: string } | null };

const allowed: RpcHandler = () => ({
  data: [{ allowed: true, remaining: 5, reset_at: new Date(Date.now() + 60_000).toISOString() }],
  error: null,
});
/** lookup_order: the phone owns ORDER_NUMBER in TENANT, nothing else. */
const owns: RpcHandler = (args) => ({
  data:
    args.p_tenant_id === TENANT && args.p_order_number === ORDER_NUMBER && String(args.p_phone).endsWith("7701234567")
      ? [{ order_number: ORDER_NUMBER, status: "delivered" }]
      : [],
  error: null,
});

function install(
  rpc: Record<string, RpcHandler> = {},
  rateLimitRows: Row[] = [],
  options: Omit<FakeSupabaseOptions, "rpc"> = {},
) {
  const fake = createFakeSupabase(
    {
      customer_points: [
        { tenant_id: TENANT, phone: PHONE, balance: 40 },
        { tenant_id: OTHER_TENANT, phone: PHONE, balance: 900 },
      ],
      api_rate_limits: rateLimitRows,
    },
    { ...options, rpc: { consume_rate_limit: allowed, lookup_order: owns, ...rpc } },
  );
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://x/api/loyalty/balance", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const body = (over: Record<string, unknown> = {}) => ({
  tenant_id: TENANT,
  phone: PHONE,
  order_number: ORDER_NUMBER,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/loyalty/balance", () => {
  it("no longer answers a GET with a phone in the query string", () => {
    // The old GET returned any phone's balance to anyone.
    expect("GET" in route).toBe(false);
  });

  it("requires an order of that phone as proof — a phone alone gets nothing", async () => {
    const fake = install();
    const res = await route.POST(req({ tenant_id: TENANT, phone: PHONE }));
    expect(res.status).toBe(400);
    expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
  });

  it("returns the balance when the phone owns the order", async () => {
    const fake = install();
    const res = await route.POST(req(body({ phone: "0770 123 4567", order_number: ` ${ORDER_NUMBER} ` })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ balance: 40 });
    expect(fake.rpcCalls.find((c) => c.fn === "lookup_order")?.args).toEqual({
      p_tenant_id: TENANT,
      p_phone: PHONE,
      p_order_number: ORDER_NUMBER,
    });
  });

  it("404s, without reading the balance, when the phone does not own the order", async () => {
    install();
    const wrongPhone = await route.POST(req(body({ phone: "07709999999" })));
    const wrongOrder = await route.POST(req(body({ order_number: "4260910008" })));
    const wrongTenant = await route.POST(req(body({ tenant_id: OTHER_TENANT })));
    for (const res of [wrongPhone, wrongOrder, wrongTenant]) {
      expect(res.status).toBe(404);
      expect(await res.json()).not.toHaveProperty("balance");
    }
  });

  it("404s for an order that is not delivered yet: checkout gives anyone a fresh number for any phone", async () => {
    for (const status of ["placed", "confirmed", "shipped"]) {
      install({
        lookup_order: (args) => ({
          data: args.p_order_number === ORDER_NUMBER ? [{ order_number: ORDER_NUMBER, status }] : [],
          error: null,
        }),
      });
      const res = await route.POST(req(body()));
      expect(res.status).toBe(404);
      expect(await res.json()).not.toHaveProperty("balance");
    }
  });

  it("answers the same 404 whether or not the phone has points", async () => {
    install({ lookup_order: () => ({ data: [], error: null }) });
    const res = await route.POST(req(body()));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("returns 0 for an owner who has no points row yet", async () => {
    install();
    const fake = createFakeSupabase({ customer_points: [] }, { rpc: { consume_rate_limit: allowed, lookup_order: owns } });
    vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
    const res = await route.POST(req(body()));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ balance: 0 });
  });

  it("limits per IP, per order and per hashed phone, fail-closed, before the ownership check", async () => {
    const fake = install();
    await route.POST(req(body(), { "x-forwarded-for": "203.0.113.7, 10.0.0.1" }));
    const keys = fake.rpcCalls.filter((c) => c.fn === "consume_rate_limit").map((c) => String(c.args._key));
    expect(keys).toContain("loyalty:ip:203.0.113.7");
    expect(keys).toContain(`loyalty:order:${TENANT}:${ORDER_NUMBER}`);
    expect(keys.some((k) => k.startsWith("loyalty:phone:"))).toBe(true);
    expect(keys.join(" ")).not.toContain("7701234567");
  });

  it("429s with Retry-After when a bucket is exhausted, and does not check ownership", async () => {
    const fake = install({
      consume_rate_limit: () => ({
        data: [{ allowed: false, remaining: 0, reset_at: new Date(Date.now() + 120_000).toISOString() }],
        error: null,
      }),
    });
    const res = await route.POST(req(body()));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
  });

  it("refuses when the limiter is unavailable (fail-closed)", async () => {
    const fake = install({ consume_rate_limit: () => ({ data: null, error: { message: "down" } }) });
    const res = await route.POST(req(body()));
    expect(res.status).toBe(429);
    expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
  });

  it("503s when the ownership check itself fails, rather than answering 'not found'", async () => {
    install({ lookup_order: () => ({ data: null, error: { message: "boom" } }) });
    const res = await route.POST(req(body()));
    expect(res.status).toBe(503);
  });

  it("400s on a malformed body or a phone that is not an Iraqi mobile", async () => {
    install();
    expect((await route.POST(req({ tenant_id: "nope", phone: PHONE, order_number: ORDER_NUMBER }))).status).toBe(400);
    expect((await route.POST(req(body({ order_number: "   " })))).status).toBe(400);
    expect((await route.POST(req(body({ phone: "12345" })))).status).toBe(400);
  });

  describe("the day's wrong guesses (round 3, G#7)", () => {
    const IP = "203.0.113.7";
    const PHONE_MISSES = `proof-miss:phone:${phoneBucket(TENANT, PHONE)}`.toLowerCase();
    const IP_MISSES = `proof-miss:ip:${TENANT}:${IP}`;
    const startedAgo = (ms: number) => new Date(Date.now() - ms).toISOString();
    const missSpends = (fake: ReturnType<typeof install>) =>
      fake.rpcCalls
        .filter((c) => c.fn === "consume_rate_limit" && String(c.args._key).startsWith("proof-miss:"))
        .map((c) => c.args);

    it("spends one of the phone's and the address's day budget on a wrong order number", async () => {
      const fake = install();
      const res = await route.POST(req(body({ order_number: "4260910008" }), { "x-forwarded-for": IP }));
      expect(res.status).toBe(404);
      expect(missSpends(fake)).toEqual([
        { _key: PHONE_MISSES, _limit: 20, _window_seconds: 86_400 },
        { _key: PHONE_MISSES.replace("proof-miss:phone:", "proof-miss:phone-week:"), _limit: 30, _window_seconds: 604_800 },
        { _key: IP_MISSES, _limit: 200, _window_seconds: 86_400 },
      ]);
    });

    it("spends nothing from it on a right answer", async () => {
      const fake = install();
      for (let i = 0; i < 25; i += 1) {
        expect((await route.POST(req(body(), { "x-forwarded-for": IP }))).status).toBe(200);
      }
      expect(missSpends(fake)).toEqual([]);
    });

    it("429s for the rest of the day, without checking ownership, once the phone has 20 wrong guesses", async () => {
      const fake = install({}, [
        { bucket_key: PHONE_MISSES, request_count: 20, window_start: startedAgo(3_600_000) },
      ]);
      const res = await route.POST(req(body(), { "x-forwarded-for": IP }));
      expect(res.status).toBe(429);
      const retryAfter = Number(res.headers.get("Retry-After"));
      expect(retryAfter).toBeGreaterThan(82_000);
      expect(retryAfter).toBeLessThanOrEqual(82_800);
      expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
    });

    it("429s once the address has 200 wrong guesses, whatever the phone", async () => {
      const fake = install({}, [{ bucket_key: IP_MISSES, request_count: 200, window_start: startedAgo(60_000) }]);
      const res = await route.POST(req(body(), { "x-forwarded-for": IP }));
      expect(res.status).toBe(429);
      expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
    });

    it("forgets yesterday's wrong guesses", async () => {
      install({}, [{ bucket_key: PHONE_MISSES, request_count: 20, window_start: startedAgo(25 * 3_600_000) }]);
      expect((await route.POST(req(body(), { "x-forwarded-for": IP }))).status).toBe(200);
    });

    it("refuses when the day's budget cannot be read (fail-closed)", async () => {
      const fake = install({}, [], { failingTables: ["api_rate_limits"] });
      const res = await route.POST(req(body(), { "x-forwarded-for": IP }));
      expect(res.status).toBe(429);
      expect(fake.rpcCalls.filter((c) => c.fn === "lookup_order")).toEqual([]);
    });
  });
});
