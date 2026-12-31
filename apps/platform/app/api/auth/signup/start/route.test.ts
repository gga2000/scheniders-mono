import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => ({ rpc }) }));
const consumeRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit, rateLimitHeaders: () => ({}) }));
const reportOrderError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError }));

import { POST } from "./route";

const ID = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
const start = { id: ID, name: " ليالي ", phone: "+964 770 123 4567", slug: "layali", sells: ["perfume", "rockets", "perfume"], city: "" };
const post = (body: unknown = start, origin = "https://app.test") =>
    POST(
        new NextRequest("https://app.test/api/auth/signup/start", {
            method: "POST",
            headers: { "content-type": "application/json", origin, "x-forwarded-for": "203.0.113.9" },
            body: JSON.stringify(body),
        }),
    );

beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockResolvedValue({ error: null });
    consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 9, resetAt: null, retryAfterSeconds: 0 });
});

describe("POST /api/auth/signup/start", () => {
    it("saves the number as shops keep theirs, and only answers it knows", async () => {
        const res = await post();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true });
        expect(rpc.mock.calls).toEqual([
            ["signup_start_save", { _id: ID, _phone: "07701234567", _shop_name: "ليالي", _slug: "layali", _sells: ["perfume"], _city: "" }],
        ]);
    });

    it.each([
        ["a number that is not an Iraqi mobile", { ...start, phone: "12345" }],
        ["an id that is not one", { ...start, id: "1" }],
        ["a name longer than a shop's", { ...start, name: "م".repeat(121) }],
        ["nothing", null],
    ])("refuses %s", async (_what, body) => {
        expect((await post(body)).status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("refuses another page's request and a flood from one address", async () => {
        expect((await post(start, "https://noor.usefermi.com")).status).toBe(403);
        consumeRateLimit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: new Date(), retryAfterSeconds: 60 });
        expect((await post()).status).toBe(429);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("reports a save that failed, without the number", async () => {
        rpc.mockResolvedValue({ error: { message: "busy" } });
        expect((await post()).status).toBe(500);
        expect(reportOrderError).toHaveBeenCalledWith(new Error("Sign-up start not saved: busy"), { operation: "signup-start-save" });
    });
});
