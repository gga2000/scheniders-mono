import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
    requireRequestCaller: vi.fn(),
    upsert: vi.fn(),
    planAllowed: true,
    readError: null as null | { message: string },
}));

vi.mock("@/lib/auth/require-request-caller", () => ({ requireRequestCaller: mocks.requireRequestCaller }));
vi.mock("@/lib/plan-gate", () => ({
    shopHasFeature: async () => ({ ok: true, allowed: mocks.planAllowed }),
    planLockedBody: (feature: string) => ({ error: "plan_feature_locked", feature }),
}));
vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({
        from: () => {
            const q = {
                select: () => q,
                eq: () => q,
                maybeSingle: async () => (mocks.readError ? { data: null, error: mocks.readError } : { data: { value: { enabled: true, numbers: [] } }, error: null }),
                upsert: (...args: unknown[]) => (mocks.upsert(...args), Promise.resolve({ error: null })),
            };
            return q;
        },
    }),
}));

import { GET, POST, PUT, DELETE } from "./route";

const req = (method: string, body?: unknown, query = "") =>
    new NextRequest(`http://x/api/settings/staff-alert${query}`, {
        method,
        headers: { Authorization: "Bearer t" },
        body: body ? JSON.stringify(body) : undefined,
    });

const denied = () => ({ ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) });
const admin = { ok: true, userId: "u1", tenantId: "t1", role: "admin", platformAdmin: false };

beforeEach(() => {
    vi.clearAllMocks();
    mocks.planAllowed = true;
    mocks.readError = null;
});

describe("staff alert settings", () => {
    it("changes nothing when the saved list cannot be read, and never shows it as empty", async () => {
        mocks.requireRequestCaller.mockResolvedValue(admin);
        mocks.readError = { message: "timeout" };
        vi.spyOn(console, "error").mockImplementation(() => {});
        for (const res of [
            await GET(req("GET")),
            await POST(req("POST", { phone: "07701234567" })),
            await PUT(req("PUT", { enabled: true })),
            await DELETE(req("DELETE", undefined, "?phone=07701234567")),
        ]) {
            expect(res.status).toBe(500);
        }
        expect(mocks.upsert).not.toHaveBeenCalled();
    });

    it("lets any member read but asks for a store admin to change anything", async () => {
        mocks.requireRequestCaller.mockResolvedValue(admin);
        await GET(req("GET"));
        // Settings is closed while the store's bill is unpaid (Fermi A1).
        expect(mocks.requireRequestCaller).toHaveBeenLastCalledWith(expect.anything(), "member", { refuseWhileLocked: true });
        for (const call of [
            () => POST(req("POST", { phone: "07701234567" })),
            () => PUT(req("PUT", { enabled: false })),
            () => DELETE(req("DELETE", undefined, "?phone=07701234567")),
        ]) {
            await call();
            expect(mocks.requireRequestCaller).toHaveBeenLastCalledWith(expect.anything(), "tenant-admin", { refuseWhileLocked: true });
        }
    });

    it("a viewer or employee cannot add their own number", async () => {
        mocks.requireRequestCaller.mockResolvedValue(denied());
        const res = await POST(req("POST", { phone: "07701234567" }));
        expect(res.status).toBe(403);
        expect(mocks.upsert).not.toHaveBeenCalled();
    });

    it("on a plan without staff alerts, adding or switching on is refused but switching off and removing stay open", async () => {
        mocks.requireRequestCaller.mockResolvedValue(admin);
        mocks.planAllowed = false;

        const add = await POST(req("POST", { phone: "07701234567" }));
        expect(add.status).toBe(403);
        expect(await add.json()).toEqual({ error: "plan_feature_locked", feature: "bots.staff" });
        expect((await PUT(req("PUT", { enabled: true }))).status).toBe(403);
        expect((await PUT(req("PUT", { enabled: false, numbers: [] }))).status).toBe(403);
        expect(mocks.upsert).not.toHaveBeenCalled();

        expect((await PUT(req("PUT", { enabled: false }))).status).toBe(200);
        expect((await DELETE(req("DELETE", undefined, "?phone=07701234567"))).status).toBe(200);
        expect(mocks.upsert).toHaveBeenCalledTimes(2);
    });
});
