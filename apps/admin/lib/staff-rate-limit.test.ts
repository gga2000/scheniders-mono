import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => ({ rpc }) }));
const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({ captureException }));

const { COUNTER_DOWN_WORDS, STAFF_LIMITS, staffRateLimit, tooManyWords } = await import("./staff-rate-limit");
const { IMPORT_MAX_ROWS } = await import("./product-import");

const STAFF = "aaaaaaaa-1111-4222-8333-444444444444";
const NOW = Date.parse("2026-11-23T08:00:00Z");
/** What consume_rate_limit answers, as `.single()` gives it. */
const answers = (data: unknown, error: { message: string } | null = null) =>
  rpc.mockReturnValue({ single: async () => ({ data, error }) });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  rpc.mockReset();
  captureException.mockClear();
});
afterEach(() => vi.useRealTimers());

/*
 * Round 25 (security item 18): the costly and bulk console steps had no limit.
 */
describe("staffRateLimit", () => {
  it("counts the step for the signed-in staff login, with that step's limit and window", async () => {
    answers({ allowed: true, remaining: 19, reset_at: "2026-11-23T08:10:00Z" });
    expect(await staffRateLimit(STAFF, "analyze-profile")).toBeNull();
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", {
      _key: `console:analyze-profile:${STAFF}`,
      _limit: STAFF_LIMITS["analyze-profile"].limit,
      _window_seconds: STAFF_LIMITS["analyze-profile"].windowSeconds,
    });
  });

  it("answers 429 past the limit, with the wait in words and in Retry-After", async () => {
    answers({ allowed: false, remaining: 0, reset_at: "2026-11-23T08:04:30Z" });
    const refused = await staffRateLimit(STAFF, "export");
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("Retry-After")).toBe("270");
    expect(await refused?.json()).toEqual({ error: "Too many of these in a short time. Wait 5 minutes, then try again." });
  });

  // Audit F-04: a failed counter let top-ups and bulk steps run with no limit.
  it.each(["top-up", "bulk"] as const)("refuses %s, a step that moves money, with 503 when the counter cannot answer", async (step) => {
    answers(null, { message: "connection refused" });
    const refused = await staffRateLimit(STAFF, step);
    expect(refused?.status).toBe(503);
    expect(refused?.headers.get("Retry-After")).toBe("60");
    expect(await refused?.json()).toEqual({ error: COUNTER_DOWN_WORDS });
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it("refuses a money step when the counter answers something it cannot read", async () => {
    answers({ allowed: "yes" });
    expect((await staffRateLimit(STAFF, "top-up"))?.status).toBe(503);
  });

  it.each(["analyze-profile", "export", "lead-import", "product-import-images"] as const)(
    "lets %s, a step that moves no money, go ahead when the counter cannot answer, and tells Sentry",
    async (step) => {
      answers(null, { message: "connection refused" });
      expect(await staffRateLimit(STAFF, step)).toBeNull();
      expect(captureException).toHaveBeenCalledTimes(1);
    },
  );

  it("says for every step whether it waits when the counter is down, and only money steps wait", () => {
    const refusing = Object.entries(STAFF_LIMITS)
      .filter(([, rule]) => rule.whenCounterFails === "refuse")
      .map(([step]) => step)
      .sort();
    expect(refusing).toEqual(["bulk", "take-back", "top-up"]);
  });

  // Audit F-04: the product image fetch had no limit at all.
  it("limits the product image fetch per staff login, with room for one whole import", async () => {
    answers({ allowed: false, remaining: 0, reset_at: "2026-11-23T08:30:00Z" });
    expect((await staffRateLimit(STAFF, "product-import-images"))?.status).toBe(429);
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", {
      _key: `console:product-import-images:${STAFF}`,
      _limit: STAFF_LIMITS["product-import-images"].limit,
      _window_seconds: STAFF_LIMITS["product-import-images"].windowSeconds,
    });
    // One call per product: a file of the most rows the import takes fits in one window.
    expect(STAFF_LIMITS["product-import-images"].limit).toBeGreaterThanOrEqual(IMPORT_MAX_ROWS);
  });

  it("says a wait of a minute or less as a minute", () => {
    expect(tooManyWords(1)).toBe("Too many of these in a short time. Wait a minute, then try again.");
    expect(tooManyWords(60)).toBe("Too many of these in a short time. Wait a minute, then try again.");
    expect(tooManyWords(61)).toBe("Too many of these in a short time. Wait 2 minutes, then try again.");
  });
});
