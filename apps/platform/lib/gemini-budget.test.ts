// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) => ({ single: async () => db.answer(name, args) }),
    }),
}));

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);

import { GeminiTicket, geminiDailyCaps, geminiRefusalResponse, spendGeminiCall } from "./gemini-budget";

const NOW = Date.parse("2026-11-29T12:00:00Z");
const IN_TWO_HOURS = new Date(NOW + 7_200_000).toISOString();
const allowed = { data: { allowed: true, refused: null, reset_at: IN_TWO_HOURS, never_paid: false, half_crossed: false }, error: null };
const refusedBy = (refused: "store" | "never_paid" | "platform") => ({
    data: { allowed: false, refused, reset_at: IN_TWO_HOURS, never_paid: refused === "never_paid" },
    error: null,
});
/**
 * What spendGeminiCall asks consume_ai_budget for: `share` is the store's if
 * it has paid; one that never paid has at most a fiftieth of the day (100).
 */
const budgetArgs = (tenant: string, share: number) => ({
    _budget: "gemini",
    _tenant: tenant,
    _store_cap: share,
    _never_paid_store_cap: Math.min(share, 100),
    _never_paid_cap: 2_500,
    _platform_cap: 5_000,
    _window_seconds: 86_400,
});

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    db.answer.mockReset();
    db.answer.mockResolvedValue(allowed);
    sentry.captureMessage.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
});

/** The ticket a spend that was allowed hands back. */
async function ticketFor(tenantId: string, newTrial = false): Promise<GeminiTicket> {
    const spend = await spendGeminiCall(tenantId, { newTrial });
    if (!spend.ok) throw new Error("refused");
    return spend.ticket;
}

/**
 * Audit C-02: every Gemini meter was per store, so the bill grew with every
 * signup. One daily counter for the whole platform now caps it, failing
 * closed; no store may take more than a fifth of it, and a store on trial in
 * its first day a fiftieth. Round 4, N-02: the stores that never paid take at
 * most half of it together, so paying stores keep the other half.
 */
describe("spendGeminiCall", () => {
    it("spends from the store's share, the never-paid half and the platform's day in one step, and hands back a ticket", async () => {
        const spend = await spendGeminiCall("t1", { newTrial: false });
        expect(spend.ok && spend.ticket).toBeInstanceOf(GeminiTicket);
        expect(db.answer.mock.calls).toEqual([["consume_ai_budget", budgetArgs("t1", 1_000)]]);
    });

    it("holds a store that never paid to a fiftieth of the day however old it is, so a few throwaway stores cannot use up the day (IA-R4-01)", async () => {
        await spendGeminiCall("t1", { newTrial: false });
        const args = db.answer.mock.calls[0]?.[1] as { _store_cap: number; _never_paid_store_cap: number; _never_paid_cap: number };
        expect(args._never_paid_store_cap).toBe(100);
        expect(args._store_cap).toBe(1_000);
        // Even all 25 such stores at their share cannot pass the half they share.
        expect(args._never_paid_store_cap * 25).toBe(args._never_paid_cap);
    });

    it("charges a store on trial in its first day against the trial share, 100 at the default cap", async () => {
        await spendGeminiCall("t1", { newTrial: true });
        expect(db.answer).toHaveBeenCalledWith("consume_ai_budget", budgetArgs("t1", 100));
    });

    it("tells a store that never paid that AI reading is paused once the never-paid half is used up", async () => {
        db.answer.mockResolvedValueOnce(refusedBy("never_paid"));
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual({ ok: false, code: "gemini_platform_day", retryAfterSeconds: 7_200 });
    });

    it("warns Sentry once, on the read that takes the platform's day past half", async () => {
        db.answer.mockResolvedValueOnce({ data: { ...allowed.data, half_crossed: true }, error: null });
        await spendGeminiCall("t1", { newTrial: false });
        await spendGeminiCall("t1", { newTrial: false });
        expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
        expect(sentry.captureMessage).toHaveBeenCalledWith(
            "AI budget: gemini passed half of the platform's 5000 calls for the day",
            expect.objectContaining({ level: "warning", fingerprint: ["ai-budget-half", "gemini"] }),
        );
    });

    it("refuses a store past its share, until its window ends", async () => {
        db.answer.mockResolvedValueOnce(refusedBy("store"));
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual({ ok: false, code: "gemini_store_day", retryAfterSeconds: 7_200 });
    });

    it("refuses once the platform's day is used up", async () => {
        db.answer.mockResolvedValueOnce(refusedBy("platform"));
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual({ ok: false, code: "gemini_platform_day", retryAfterSeconds: 7_200 });
    });

    it("fails closed when the counters cannot be read or answer in a shape it does not know", async () => {
        const unreadable = { ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: 60 };
        db.answer.mockResolvedValueOnce({ data: null, error: { message: "connection refused" } });
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual(unreadable);
        db.answer.mockResolvedValueOnce({ data: { allowed: false, refused: null, reset_at: IN_TWO_HOURS, never_paid: false }, error: null });
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual(unreadable);
        db.answer.mockResolvedValueOnce({ data: { allowed: "yes" }, error: null });
        expect(await spendGeminiCall("t1", { newTrial: false })).toEqual(unreadable);
    });
});

describe("the daily cap", () => {
    it("is 5,000 requests a day, a fifth per store, a fiftieth for a new trial store and half for every store that never paid, while GEMINI_DAILY_CALL_CAP is unset", () => {
        expect(geminiDailyCaps()).toEqual({ platform: 5_000, store: 1_000, newTrialStore: 100, neverPaid: 2_500, neverPaidStore: 100 });
        expect(geminiDailyCaps(13)).toEqual({ platform: 13, store: 3, newTrialStore: 1, neverPaid: 7, neverPaidStore: 1 });
    });

    it("is read from GEMINI_DAILY_CALL_CAP through lib/env, which refuses a value that is not a whole number", async () => {
        vi.resetModules();
        vi.stubEnv("GEMINI_DAILY_CALL_CAP", "20000");
        const budget = await import("./gemini-budget");
        expect(budget.geminiDailyCaps()).toEqual({ platform: 20_000, store: 4_000, newTrialStore: 400, neverPaid: 10_000, neverPaidStore: 400 });

        vi.resetModules();
        vi.stubEnv("GEMINI_DAILY_CALL_CAP", "lots");
        await expect(import("./env")).rejects.toThrow(/GEMINI_DAILY_CALL_CAP/);
    });
});

describe("GeminiTicket", () => {
    it("pays for one request only", async () => {
        const ticket = await ticketFor("t1");
        GeminiTicket.redeem(ticket);
        expect(() => GeminiTicket.redeem(ticket)).toThrow("already paid for a read");
    });

    it("refuses an object that only looks like a ticket", async () => {
        const lookalike = { use: () => undefined, redeem: () => undefined } as unknown as GeminiTicket;
        expect(() => GeminiTicket.redeem(lookalike)).toThrow("Only a ticket from spendGeminiCall");
        expect(() => GeminiTicket.spendAnother(lookalike)).toThrow("Only a ticket from spendGeminiCall");
        expect(db.answer).not.toHaveBeenCalled();
    });

    it("cannot be made outside the budget", () => {
        expect(() => new GeminiTicket(Symbol("gemini-ticket") as never, "t1", { newTrial: false })).toThrow("come from spendGeminiCall");
    });

    it("spends another unit for the same store, on the same share, for a second request", async () => {
        const ticket = await ticketFor("t9", true);
        const again = await GeminiTicket.spendAnother(ticket);
        expect(again.ok && again.ticket).toBeInstanceOf(GeminiTicket);
        expect(db.answer.mock.calls.map(([, args]) => args)).toEqual([budgetArgs("t9", 100), budgetArgs("t9", 100)]);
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
