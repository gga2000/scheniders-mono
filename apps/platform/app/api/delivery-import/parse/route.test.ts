// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Plans phase 2, round 5: Start imports 4 Prime statements a month. The
 * upload says so before the statement is read, so nobody reviews a
 * statement they cannot import.
 */
const state = vi.hoisted(() => ({
    meter: { allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 60 } as Record<string, unknown>,
    allowance: vi.fn(),
    parse: vi.fn(),
}));

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        rpc: (name: string, args: Record<string, unknown>) => Promise.resolve(state.allowance(name, args)),
    }),
}));
vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: async () => ({ ok: true, userId: "user-1", tenantId: "t1", role: "admin", platformAdmin: false }),
}));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: async () => state.meter, rateLimitHeaders: () => ({}) }));
vi.mock("@/lib/delivery-import/pdf-parser", () => ({ parsePrimeDeliveryPDF: state.parse }));

import { POST } from "./route";

function upload(): Request {
    const form = new FormData();
    form.set("file", new File(["%PDF-1.4\n"], "statement.pdf", { type: "application/pdf" }));
    return new Request("http://x/api/delivery-import/parse", { method: "POST", headers: { Authorization: "Bearer tok" }, body: form });
}

beforeEach(() => {
    state.meter = { allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 60 };
    state.allowance.mockReset();
    state.parse.mockReset();
    state.parse.mockResolvedValue({ header: { receiptNumber: "R1" }, rows: [], footerTotal: 0 });
});

describe("POST /api/delivery-import/parse: Start's statements", () => {
    it("reads the statement while the month has room, asking for the session's store", async () => {
        state.allowance.mockReturnValue({ data: { kind: "prime_statements", used: 3, limit: 4 }, error: null });
        const res = await POST(upload() as never);
        expect(res.status).toBe(200);
        expect(state.allowance).toHaveBeenCalledWith("plan_allowance", { p_tenant_id: "t1", p_kind: "prime_statements" });
        expect(state.parse).toHaveBeenCalledTimes(1);
    });

    it("answers with the plan's numbers, reading nothing, once the month is used up", async () => {
        state.allowance.mockReturnValue({ data: { kind: "prime_statements", used: 4, limit: 4 }, error: null });
        const res = await POST(upload() as never);
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ success: false, error: "plan_limit_reached", feature: "prime.statements", used: 4, limit: 4 });
        expect(state.parse).not.toHaveBeenCalled();
    });

    it("reads any number of statements on a plan with no limit", async () => {
        state.allowance.mockReturnValue({ data: { kind: "prime_statements", used: 14, limit: null }, error: null });
        expect((await POST(upload() as never)).status).toBe(200);
    });

    it("refuses (503) without reading when the month cannot be counted", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        state.allowance.mockReturnValue({ data: null, error: { message: "db down" } });
        expect((await POST(upload() as never)).status).toBe(503);
        expect(state.parse).not.toHaveBeenCalled();
        logged.mockRestore();
    });

    it("reads nothing past the store's uploads for the hour, or when they cannot be counted (C-04)", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        state.allowance.mockReturnValue({ data: { kind: "prime_statements", used: 0, limit: null }, error: null });
        state.meter = { ...state.meter, allowed: false };
        expect((await POST(upload() as never)).status).toBe(429);
        state.meter = { ...state.meter, allowed: true, error: "db down" };
        expect((await POST(upload() as never)).status).toBe(503);
        expect(state.parse).not.toHaveBeenCalled();
        logged.mockRestore();
    });
});
