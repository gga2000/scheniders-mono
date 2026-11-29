// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: vi.fn() }));

import { consumeRateLimit } from "@/lib/rate-limit";
import { GeminiTicket, geminiDailyCaps, geminiRefusalResponse, spendGeminiCall } from "./gemini-budget";

const ALLOWED = { allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 };
const REFUSED = { allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 7200 };
const DOWN = { ...ALLOWED, error: "connection refused" };

beforeEach(() => {
    vi.mocked(consumeRateLimit).mockReset();
    vi.mocked(consumeRateLimit).mockResolvedValue(ALLOWED);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
});

/**
 * Audit C-02: every Gemini meter was per store, so the bill grew with every
 * signup. One daily counter for the whole platform now caps it, failing
 * closed, and no store may take more than a fifth of it.
 */
describe("spendGeminiCall", () => {
    it("spends the store's share first, then the platform's day, and hands back a ticket", async () => {
        const spend = await spendGeminiCall("t1");
        expect(spend.ok).toBe(true);
        expect(vi.mocked(consumeRateLimit).mock.calls).toEqual([
            ["gemini-store:t1", 1_000, 86_400],
            ["gemini-platform", 5_000, 86_400],
        ]);
    });

    it("refuses a store past its share without touching the platform's counter", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(REFUSED);
        expect(await spendGeminiCall("t1")).toEqual({ ok: false, code: "gemini_store_day", retryAfterSeconds: 7200 });
        expect(consumeRateLimit).toHaveBeenCalledTimes(1);
    });

    it("refuses once the platform's day is used up", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(ALLOWED).mockResolvedValueOnce(REFUSED);
        expect(await spendGeminiCall("t1")).toEqual({ ok: false, code: "gemini_platform_day", retryAfterSeconds: 7200 });
    });

    it("fails closed when either counter cannot be read", async () => {
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(DOWN);
        expect(await spendGeminiCall("t1")).toEqual({ ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: 60 });
        vi.mocked(consumeRateLimit).mockResolvedValueOnce(ALLOWED).mockResolvedValueOnce(DOWN);
        expect(await spendGeminiCall("t1")).toEqual({ ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: 60 });
    });
});

describe("the daily cap", () => {
    it("is 5,000 reads a day, a fifth of them per store, while GEMINI_DAILY_CALL_CAP is unset", () => {
        expect(geminiDailyCaps()).toEqual({ platform: 5_000, store: 1_000 });
        expect(geminiDailyCaps(12)).toEqual({ platform: 12, store: 3 });
    });

    it("is read from GEMINI_DAILY_CALL_CAP through lib/env, which refuses a value that is not a whole number", async () => {
        vi.resetModules();
        vi.stubEnv("GEMINI_DAILY_CALL_CAP", "20000");
        const budget = await import("./gemini-budget");
        expect(budget.geminiDailyCaps()).toEqual({ platform: 20_000, store: 4_000 });

        vi.resetModules();
        vi.stubEnv("GEMINI_DAILY_CALL_CAP", "lots");
        await expect(import("./env")).rejects.toThrow(/GEMINI_DAILY_CALL_CAP/);
    });
});

describe("GeminiTicket", () => {
    it("pays for one read only", async () => {
        const spend = await spendGeminiCall("t1");
        if (!spend.ok) throw new Error("refused");
        spend.ticket.use();
        expect(() => spend.ticket.use()).toThrow("already paid for a read");
    });

    it("cannot be made outside the budget", () => {
        expect(() => new GeminiTicket(Symbol("gemini-ticket") as never)).toThrow("come from spendGeminiCall");
    });
});

describe("geminiRefusalResponse", () => {
    it("answers 429 for the store's own share and 503 for the platform's day or a counter down, with the code the browser reads", async () => {
        const store = geminiRefusalResponse({ code: "gemini_store_day", retryAfterSeconds: 900 });
        expect(store.status).toBe(429);
        expect(store.headers.get("Retry-After")).toBe("900");
        expect(await store.json()).toMatchObject({ success: false, code: "gemini_store_day" });
        expect(geminiRefusalResponse({ code: "gemini_platform_day", retryAfterSeconds: 60 }).status).toBe(503);
        expect(geminiRefusalResponse({ code: "gemini_budget_unreadable", retryAfterSeconds: 60 }).status).toBe(503);
    });
});
