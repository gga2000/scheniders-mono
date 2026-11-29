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

import { authorizeWaseetCaller, WASEET_MONEY_ROLES, WASEET_READ_ROLES, waseetAccessFor, waseetAccountAllows } from "./waseet-caller";

const ALI = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("waseetAccountAllows", () => {
    it("lets nobody use the shared account when the list is unset", () => {
        envState.WASEET_SHARED_ACCOUNT_TENANT_IDS = undefined;
        expect(waseetAccountAllows(ALI)).toBe(false);
    });

    it("lets only listed stores in", () => {
        envState.WASEET_SHARED_ACCOUNT_TENANT_IDS = ` ${ALI.toUpperCase()} `;
        expect(waseetAccountAllows(ALI)).toBe(true);
        expect(waseetAccountAllows(OTHER)).toBe(false);
    });
});

describe("waseetAccessFor (what Settings › Al-Waseet and Payouts read first, C8)", () => {
    beforeEach(() => {
        envState.WASEET_SHARED_ACCOUNT_TENANT_IDS = ALI;
    });

    it("a store not switched on may do nothing, whatever the role", () => {
        expect(waseetAccessFor(OTHER, "admin", false)).toEqual({ enabled: false, canRead: false, canManage: false, canSeeMoney: false });
    });

    it("on a switched-on store, the owner may do everything", () => {
        expect(waseetAccessFor(ALI, "admin", false)).toEqual({ enabled: true, canRead: true, canManage: true, canSeeMoney: true });
    });

    it("staff may look things up but not change the city map or see the money", () => {
        expect(waseetAccessFor(ALI, "employee", false)).toEqual({ enabled: true, canRead: true, canManage: false, canSeeMoney: false });
        expect(waseetAccessFor(ALI, "viewer", false)).toEqual({ enabled: true, canRead: false, canManage: false, canSeeMoney: false });
    });

    it("a look-only support view never reaches the courier", () => {
        expect(waseetAccessFor(ALI, "viewer", true)).toEqual({ enabled: true, canRead: false, canManage: false, canSeeMoney: false });
    });
});

describe("authorizeWaseetCaller keeps refusing what the access answer says no to", () => {
    const request = (token?: string) =>
        new NextRequest("https://app.usefermi.com/api/waseet/statuses", { headers: token ? { Authorization: `Bearer ${token}` } : {} });

    beforeEach(() => {
        envState.WASEET_SHARED_ACCOUNT_TENANT_IDS = ALI;
        auth.verifyAccessToken.mockResolvedValue({ user: { id: "u1" }, error: null });
        auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: ALI, role: "admin", platformAdmin: false, readOnly: false });
    });

    it("answers 401 without a token", async () => {
        const caller = await authorizeWaseetCaller(request(), WASEET_READ_ROLES);
        expect(caller.ok).toBe(false);
        if (!caller.ok) expect(caller.response.status).toBe(401);
    });

    it("lets the owner of a switched-on store through", async () => {
        const caller = await authorizeWaseetCaller(request("t"), WASEET_MONEY_ROLES);
        expect(caller).toEqual({ ok: true, userId: "u1", tenantId: ALI, role: "admin" });
    });

    it("refuses a store that is not switched on", async () => {
        auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: OTHER, role: "admin", platformAdmin: false, readOnly: false });
        const caller = await authorizeWaseetCaller(request("t"), WASEET_READ_ROLES);
        expect(caller.ok).toBe(false);
        if (!caller.ok) expect(caller.response.status).toBe(403);
    });

    it("refuses staff the money", async () => {
        auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: ALI, role: "employee", platformAdmin: false, readOnly: false });
        const caller = await authorizeWaseetCaller(request("t"), WASEET_MONEY_ROLES);
        expect(caller.ok).toBe(false);
        if (!caller.ok) expect(caller.response.status).toBe(403);
    });

    it("refuses a look-only support view", async () => {
        auth.resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: ALI, role: "viewer", platformAdmin: false, readOnly: true });
        const caller = await authorizeWaseetCaller(request("t"), WASEET_READ_ROLES);
        expect(caller.ok).toBe(false);
        if (!caller.ok) expect(await caller.response.json()).toEqual({ success: false, error: "support view is read only" });
    });
});
