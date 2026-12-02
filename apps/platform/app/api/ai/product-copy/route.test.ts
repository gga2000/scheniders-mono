import { describe, it, expect, vi, beforeEach } from "vitest";

// The billing lock (Fermi A1) is read from the database: the store is not
// locked unless a test locks it.
const lockState = vi.hoisted(() => ({ locked: false }));
vi.mock("@/lib/billing/lock-refusal", async () => {
    const { NextResponse } = await import("next/server");
    return {
        billingLockRefusal: async () =>
            lockState.locked ? NextResponse.json({ code: "billing_locked" }, { status: 402 }) : null,
    };
});

// consume_ai_budget, behind the real lib/anthropic-budget.
const budget = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: vi.fn(),
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) => ({ single: async () => budget.answer(name, args) }),
    }),
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: vi.fn(async () => ({ ok: true, tenantId: "t1", role: "employee", platformAdmin: false })),
}));
vi.mock("@/lib/auth/caller-has-permission", () => ({
    callerHasPermission: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 })),
    rateLimitHeaders: () => ({}),
}));

import { POST } from "./route";
import { verifyAccessToken } from "@/lib/supabase-server";
import { resolveActiveTenant } from "@/lib/auth/resolve-active-tenant";
import { consumeRateLimit } from "@/lib/rate-limit";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";

function req(body: unknown, auth = "Bearer tok"): Request {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (auth) headers.Authorization = auth;
    return new Request("http://x/api/ai/product-copy", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    });
}

const COPY = {
    en: { title: "Soy Candle", description: "Clean burn." },
    ar: { title: "شمعة", description: "وصف." },
    ku: { title: "مۆم", description: "پێناسە." },
};

// Always ahead of the clock: the refusal answers Retry-After only for a reset still to come.
const RESET_AT = new Date(Date.now() + 3_600_000).toISOString();
const budgetSays = (refused: "store" | "never_paid" | "platform" | null) => ({
    data: refused === null
        ? { allowed: true, refused: null, reset_at: RESET_AT, never_paid: true, half_crossed: false }
        : { allowed: false, refused, reset_at: RESET_AT, never_paid: true },
    error: null,
});

const succeeds = () =>
    vi.fn(async () => ({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: JSON.stringify(COPY) }] }),
    }));

beforeEach(() => {
    vi.clearAllMocks();
    process.env.ANTHROPIC_API_KEY = "test-key";
    lockState.locked = false;
    budget.answer.mockResolvedValue(budgetSays(null));
});

describe("POST /api/ai/product-copy", () => {
    it("401s without a token", async () => {
        const res = await POST(req({ name: "X" }, "") as never);
        expect(res.status).toBe(401);
    });

    it("401s on an invalid token", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({
            user: null,
            error: "bad",
        });
        const res = await POST(req({ name: "X" }) as never);
        expect(res.status).toBe(401);
    });

    it("403s a signed-in account that belongs to no store", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        vi.mocked(resolveActiveTenant).mockResolvedValueOnce({ ok: false, status: 403, error: "No store" } as never);
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const res = await POST(req({ name: "X" }) as never);
        expect(res.status).toBe(403);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("403s a member without products.edit before spending the store's AI budget", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        const { NextResponse } = await import("next/server");
        vi.mocked(callerHasPermission).mockResolvedValueOnce({
            ok: false,
            response: NextResponse.json({ success: false }, { status: 403 }),
        });
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const res = await POST(req({ name: "X" }) as never);
        expect(res.status).toBe(403);
        expect(vi.mocked(callerHasPermission).mock.calls[0][2]).toBe("products.edit");
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("402s a store locked until its bill is paid, before spending the AI budget", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        lockState.locked = true;
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const res = await POST(req({ name: "X" }) as never);
        expect(res.status).toBe(402);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("429s once the store's hourly AI budget is spent, and 503s when the limiter is down", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect((await POST(req({ name: "X" }) as never)).status).toBe(429);
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0, error: "db down" });
        expect((await POST(req({ name: "X" }) as never)).status).toBe(503);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(vi.mocked(consumeRateLimit).mock.calls[0][0]).toBe("ai-product-copy:t1");
    });

    it("400s on invalid input", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({
            user: { id: "u1" },
            error: null,
        });
        const res = await POST(req({ name: "" }) as never);
        expect(res.status).toBe(400);
    });

    it("returns trilingual copy on success", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({
            user: { id: "u1" },
            error: null,
        });
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ content: [{ type: "text", text: JSON.stringify(COPY) }] }),
        }));
        vi.stubGlobal("fetch", fetchMock);

        const res = await POST(req({ name: "Soy Candle", tone: "luxury" }) as never);
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.copy.ar.title).toBe("شمعة");
        expect(json.copy.ku.description).toBe("پێناسە.");
        // model + structured output wired
        const [, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
        const sentBody = JSON.parse(init.body);
        expect(sentBody.model).toBe("claude-opus-4-8");
        expect(sentBody.output_config.format.type).toBe("json_schema");
    });

    it("502s when the model returns malformed copy", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({
            user: { id: "u1" },
            error: null,
        });
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({
                ok: true,
                json: async () => ({ content: [{ type: "text", text: "{not valid}" }] }),
            })),
        );
        const res = await POST(req({ name: "X" }) as never);
        expect(res.status).toBe(502);
    });

    /** Audit round 4, N-01: the Claude routes had per-store hourly meters and no platform day. */
    it("spends from the same Claude day as store copy, before asking Anthropic", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        vi.stubGlobal("fetch", succeeds());
        expect((await POST(req({ name: "Soy Candle" }) as never)).status).toBe(200);
        expect(budget.answer).toHaveBeenCalledWith(
            "consume_ai_budget",
            expect.objectContaining({ _budget: "anthropic", _tenant: "t1", _platform_cap: 200, _never_paid_cap: 100 }),
        );
    });

    it("refuses without asking Anthropic when the day is used up or its counters cannot be read, and spends nothing on bad input", async () => {
        (verifyAccessToken as ReturnType<typeof vi.fn>).mockResolvedValue({ user: { id: "u1" }, error: null });
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const fetchMock = succeeds();
        vi.stubGlobal("fetch", fetchMock);
        budget.answer.mockResolvedValueOnce(budgetSays("store"));
        expect((await POST(req({ name: "X" }) as never)).status).toBe(429);
        budget.answer.mockResolvedValueOnce(budgetSays("never_paid"));
        expect((await POST(req({ name: "X" }) as never)).status).toBe(503);
        budget.answer.mockResolvedValueOnce({ data: { allowed: "yes" }, error: null });
        expect((await POST(req({ name: "X" }) as never)).status).toBe(503);
        expect(fetchMock).not.toHaveBeenCalled();

        budget.answer.mockClear();
        expect((await POST(req({ name: "" }) as never)).status).toBe(400);
        expect(budget.answer).not.toHaveBeenCalled();
        warn.mockRestore();
        error.mockRestore();
    });
});
