import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpc, from, eq, maybeSingle } = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { rpc: vi.fn(), from: vi.fn(() => ({ select })), eq, maybeSingle };
});
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServiceClient: () => ({ rpc, from }),
}));

import { clientIp, consumeRateLimit, phoneBucket, rateLimitSpent } from "./rate-limit";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("consumeRateLimit", () => {
  it("passes the limiter's verdict through, with seconds until reset", async () => {
    const reset = new Date(Date.now() + 90_000).toISOString();
    rpc.mockResolvedValue({ data: [{ allowed: false, remaining: 0, reset_at: reset }], error: null });
    const r = await consumeRateLimit("k", 5, 60, "fail-closed");
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", { _key: "k", _limit: 5, _window_seconds: 60 });
    expect(r.allowed).toBe(false);
    expect(r.retryAfterSeconds).toBeGreaterThan(80);
    expect(r.retryAfterSeconds).toBeLessThanOrEqual(90);
  });

  it("fail-closed refuses when the limiter is unavailable", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await consumeRateLimit("k", 5, 60, "fail-closed")).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 0 });
  });

  it("fail-open serves, and logs, when the limiter is unavailable", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await consumeRateLimit("k", 5, 60, "fail-open")).toEqual({ allowed: true, remaining: 5, retryAfterSeconds: 0 });
    expect(console.error).toHaveBeenCalled();
  });
});

describe("rateLimitSpent", () => {
  const startedAgo = (ms: number) => new Date(Date.now() - ms).toISOString();

  it("reads the current window's count, without spending a unit", async () => {
    maybeSingle.mockResolvedValue({ data: { request_count: 7, window_start: startedAgo(600_000) }, error: null });
    const r = await rateLimitSpent("Proof-Miss:IP:198.51.100.2", 86_400);
    expect(from).toHaveBeenCalledWith("api_rate_limits");
    expect(eq).toHaveBeenCalledWith("bucket_key", "proof-miss:ip:198.51.100.2");
    expect(rpc).not.toHaveBeenCalled();
    expect(r?.spent).toBe(7);
    expect(r?.retryAfterSeconds).toBeGreaterThan(85_700);
    expect(r?.retryAfterSeconds).toBeLessThanOrEqual(85_800);
  });

  it("counts nothing before the first unit or once the window is over", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await rateLimitSpent("k", 60)).toEqual({ spent: 0, retryAfterSeconds: 0 });
    maybeSingle.mockResolvedValue({ data: { request_count: 50, window_start: startedAgo(61_000) }, error: null });
    expect(await rateLimitSpent("k", 60)).toEqual({ spent: 0, retryAfterSeconds: 0 });
  });

  it("cannot answer (null) when the read fails or the row is unreadable", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await rateLimitSpent("k", 60)).toBeNull();
    maybeSingle.mockResolvedValue({ data: { request_count: 1, window_start: "not a time" }, error: null });
    expect(await rateLimitSpent("k", 60)).toBeNull();
    maybeSingle.mockResolvedValue({ data: { request_count: "1" }, error: null });
    expect(await rateLimitSpent("k", 60)).toBeNull();
  });
});

describe("tenant id letter case", () => {
  it("gives every spelling of one tenant id the same bucket", async () => {
    rpc.mockResolvedValue({ data: [{ allowed: true, remaining: 4, reset_at: new Date().toISOString() }], error: null });
    const lower = "0f1e2d3c-4b5a-4987-a6b5-c4d3e2f1a0b9";
    const mixed = "0F1E2d3c-4B5A-4987-A6b5-c4d3e2f1a0b9";
    await consumeRateLimit(`track:order:${mixed}:1261110017`, 10, 600, "fail-closed");
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", expect.objectContaining({ _key: `track:order:${lower}:1261110017` }));
    expect(phoneBucket(mixed, "07709876543")).toBe(phoneBucket(lower, "0770 987 6543"));
  });
});

describe("phoneBucket", () => {
  it("is one bucket per phone however it is typed, and never one for every phone in Arabic digits", () => {
    const spellings = ["07709876543", "+964 770 987 6543", "٠٧٧٠٩٨٧٦٥٤٣", "۰۷۷۰ ۹۸۷ ۶۵۴۳"];
    expect(new Set(spellings.map((phone) => phoneBucket("t", phone))).size).toBe(1);
    expect(phoneBucket("t", "٠٧٧٠٩٨٧٦٥٤٣")).not.toBe(phoneBucket("t", "٠٧٧٠١١١٢٢٢٣"));
  });
});

describe("clientIp", () => {
  it("takes the first forwarded hop, then x-real-ip, else unknown", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
