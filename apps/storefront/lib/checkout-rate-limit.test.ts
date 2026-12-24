import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpc, bucket } = vi.hoisted(() => ({ rpc: vi.fn(), bucket: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: () => ({
    rpc,
    from: () => ({ select: () => ({ eq: (_column: string, key: string) => ({ maybeSingle: () => bucket(key) }) }) }),
  }),
}));

import {
  checkoutRateLimited,
  countPlacedOrder,
  CHECKOUT_LIMIT_PER_IP,
  CHECKOUT_LIMIT_PER_PHONE,
  CHECKOUT_WINDOW_SECONDS_PER_IP,
  CHECKOUT_WINDOW_SECONDS_PER_PHONE,
} from "./checkout-rate-limit";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const PHONE = "07701234567";

function verdict(allowed: boolean, resetInSeconds = 300) {
  return { data: [{ allowed, remaining: allowed ? 1 : 0, reset_at: new Date(Date.now() + resetInSeconds * 1000).toISOString() }], error: null };
}

type LimiterArgs = { _key: string; _limit: number; _window_seconds: number };
function calls(): LimiterArgs[] {
  return rpc.mock.calls.map((c) => c[1] as LimiterArgs);
}

beforeEach(() => {
  vi.clearAllMocks();
  bucket.mockResolvedValue({ data: null, error: null });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("checkoutRateLimited", () => {
  it("counts the attempt against the address and only reads the phone's hour", async () => {
    rpc.mockResolvedValue(verdict(true));
    const r = await checkoutRateLimited(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }), TENANT, PHONE);
    expect(r).toBeNull();
    // A12: an outage or a moved price must not use up the shopper's tries.
    expect(calls()).toEqual([
      { _key: "checkout:ip:203.0.113.7", _limit: CHECKOUT_LIMIT_PER_IP, _window_seconds: CHECKOUT_WINDOW_SECONDS_PER_IP },
    ]);
    expect(bucket).toHaveBeenCalledTimes(1);
  });

  it("counts a placed order in the hashed (tenant, phone) bucket the read asks", async () => {
    rpc.mockResolvedValue(verdict(true));
    await countPlacedOrder(TENANT, PHONE);
    const [phone] = calls();
    expect(phone._key).toMatch(/^checkout:phone:[0-9a-f]{32}$/);
    expect(phone._key).not.toContain("7701234567");
    expect(phone).toMatchObject({ _limit: CHECKOUT_LIMIT_PER_PHONE, _window_seconds: CHECKOUT_WINDOW_SECONDS_PER_PHONE });
    await checkoutRateLimited(new Headers(), TENANT, PHONE);
    expect(bucket).toHaveBeenCalledWith(phone._key);
  });

  it("keys the phone per tenant and on its last ten digits", async () => {
    await checkoutRateLimited(new Headers(), TENANT, "07701234567");
    await checkoutRateLimited(new Headers(), TENANT, "+964 770 123 4567");
    await checkoutRateLimited(new Headers(), "0e0e0e0e-b5a6-4789-8f12-cd34ef567890", "07701234567");
    const keys = bucket.mock.calls.map((c) => c[0]);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("counts one phone once however the tenant id is written", async () => {
    rpc.mockResolvedValue(verdict(true));
    await checkoutRateLimited(new Headers(), TENANT, PHONE);
    await checkoutRateLimited(new Headers(), TENANT.toUpperCase(), PHONE);
    const [a, b] = calls().map((c) => c._key);
    expect(a).toBe(b);
  });

  it("skips the IP bucket when the edge gave no address", async () => {
    await checkoutRateLimited(new Headers(), TENANT, PHONE);
    expect(calls()).toEqual([]);
  });

  it("returns the wait once the phone's placed orders fill its hour", async () => {
    rpc.mockResolvedValue(verdict(true));
    const spent = (n: number) => ({ data: { request_count: n, window_start: new Date(Date.now() - 1_800_000).toISOString() }, error: null });
    const headers = new Headers({ "x-real-ip": "198.51.100.4" });
    bucket.mockResolvedValue(spent(CHECKOUT_LIMIT_PER_PHONE - 1));
    expect(await checkoutRateLimited(headers, TENANT, PHONE)).toBeNull();
    bucket.mockResolvedValue(spent(CHECKOUT_LIMIT_PER_PHONE));
    const r = await checkoutRateLimited(headers, TENANT, PHONE);
    expect(r).toBeGreaterThan(1790);
    expect(r).toBeLessThanOrEqual(1800);
  });

  it("lets the order through when the limiter is down (fail-open)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    bucket.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await checkoutRateLimited(new Headers({ "x-real-ip": "198.51.100.4" }), TENANT, PHONE)).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("keeps the limits generous enough for shoppers behind one carrier address", () => {
    // At least one order every 30 s from a single address, and room for a
    // shopper to correct an order a few times.
    expect(CHECKOUT_LIMIT_PER_IP / CHECKOUT_WINDOW_SECONDS_PER_IP).toBeGreaterThanOrEqual(1 / 30);
    expect(CHECKOUT_LIMIT_PER_PHONE).toBeGreaterThanOrEqual(3);
  });
});
