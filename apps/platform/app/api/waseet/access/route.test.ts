import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const envState = vi.hoisted(() => ({ WASEET_SHARED_ACCOUNT_TENANT_IDS: undefined as string | undefined }));
const auth = vi.hoisted(() => ({
    verifyAccessToken: vi.fn(),
    resolveActiveTenant: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ env: envState }));
vi.mock("@/lib/supabase-server", () => ({ verifyAccessToken: auth.verifyAccessToken }));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: auth.resolveActiveTenant,
    SUPPORT_VIEW_READ_ONLY: "support view is read only",
}));
vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_job: string, handler: unknown) => handler }));

import { GET } from "./route";

const ALLOWED = "11111111-1111-4111-8111-111111111111";
const NEW_SHOP = "44444444-4444-4444-8444-444444444444";

const get = (token = "token") =>
    GET(new NextRequest("https://app.usefermi.com/api/waseet/access", { headers: token ? { Authorization: `Bearer ${token}` } : {} }));

beforeEach(() => {
    envState.WASEET_SHARED_ACCOUNT_TENANT_IDS = `${ALLOWED},33333333-3333-4333-8333-333333333333`;
    auth.verifyAccessToken.mockResolvedValue({ user: { id: "u1" }, error: null });
    auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: NEW_SHOP, role: "admin", platformAdmin: false, readOnly: false });
});

describe("GET /api/waseet/access (C8)", () => {
    it("tells a store that is not switched on so, and nothing about any other store", async () => {
        const res = await get();
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(JSON.parse(text)).toEqual({ success: true, data: { enabled: false, canRead: false, canManage: false, canSeeMoney: false } });
        // Booleans only: no store ids, no list.
        expect(text).not.toContain(ALLOWED);
        expect(text).not.toContain(NEW_SHOP);
        expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    });

    it("answers for the caller's own current store, as the server resolves it", async () => {
        auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: ALLOWED, role: "employee", platformAdmin: false, readOnly: false });
        const body = await (await get()).json();
        expect(body).toEqual({ success: true, data: { enabled: true, canRead: true, canManage: false, canSeeMoney: false } });
        expect(auth.resolveActiveTenant).toHaveBeenCalledWith("u1");
    });

    it("refuses without a signed-in caller", async () => {
        expect((await get("")).status).toBe(401);
        auth.verifyAccessToken.mockResolvedValue({ user: null, error: new Error("bad token") });
        expect((await get()).status).toBe(401);
    });

    it("refuses someone who is not an active member", async () => {
        auth.resolveActiveTenant.mockResolvedValue({ ok: false, status: 403, error: "No active store" });
        expect((await get()).status).toBe(403);
    });
});
