import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { SHOP_NAME_MAX } from "@scheniders/shared";

import type { RequestCaller } from "@/lib/auth/require-request-caller";

const state = vi.hoisted(() => ({
    caller: null as RequestCaller | null,
    calls: [] as { requirement: string; options: unknown }[],
    rpc: vi.fn(),
    blocked: false,
}));

vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: async (_req: Request, requirement: string, options: unknown) => {
        state.calls.push({ requirement, options });
        if (!state.caller) throw new Error("test did not set a caller");
        return state.caller;
    },
}));

vi.mock("@/lib/supabase-server", () => ({
    createSupabaseServiceClient: () => ({ rpc: state.rpc }),
}));

vi.mock("@/lib/restrictions", async () => {
    class TenantBlockedError extends Error {
        readonly code = "TENANT_PAUSED";
        constructor(readonly block: string) {
            super(`Tenant action blocked: ${block}`);
        }
    }
    return {
        TenantBlockedError,
        assertNotBlocked: async (_tenantId: string, block: string) => {
            if (state.blocked) throw new TenantBlockedError(block);
        },
        blockedResponseBody: (err: InstanceType<typeof TenantBlockedError>) => ({ code: err.code, block: err.block }),
    };
});

import { PATCH } from "./route";

const admin: RequestCaller = {
    ok: true,
    userId: "u1",
    tenantId: "tenant-a",
    role: "admin",
    platformAdmin: false,
    readOnly: false,
};

const saved = { name: "بيت الحقائب", set_logo: true, logo_url: "https://cdn.example/bags.png", live: true, draft: false };

const patch = (body: unknown) =>
    new Request("http://x/api/tenant/identity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: "Bearer t" },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });

beforeEach(() => {
    state.caller = admin;
    state.calls = [];
    state.rpc.mockReset();
    state.rpc.mockResolvedValue({ data: saved, error: null });
    state.blocked = false;
});

describe("PATCH /api/tenant/identity", () => {
    it("saves the caller's own shop as its admin, refused while the bill is unpaid", async () => {
        const res = await PATCH(patch({ name: "  بيت   الحقائب ", logo_url: "https://cdn.example/bags.png" }));
        expect(state.calls).toEqual([{ requirement: "tenant-admin", options: { refuseWhileLocked: true } }]);
        expect(state.rpc).toHaveBeenCalledWith("set_shop_identity", {
            p_tenant_id: "tenant-a",
            p_name: "بيت الحقائب",
            p_set_logo: true,
            p_logo_url: "https://cdn.example/bags.png",
        });
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ success: true, data: saved });
    });

    it("ignores a shop named in the body", async () => {
        await PATCH(patch({ name: "Bags", tenant_id: "tenant-b" }));
        expect(state.rpc).toHaveBeenCalledWith("set_shop_identity", expect.objectContaining({ p_tenant_id: "tenant-a" }));
    });

    it("leaves out what the body leaves out, and removes the logo on null", async () => {
        await PATCH(patch({ name: "Bags" }));
        expect(state.rpc).toHaveBeenLastCalledWith("set_shop_identity", {
            p_tenant_id: "tenant-a",
            p_name: "Bags",
            p_set_logo: false,
            p_logo_url: null,
        });
        await PATCH(patch({ logo_url: null }));
        expect(state.rpc).toHaveBeenLastCalledWith("set_shop_identity", {
            p_tenant_id: "tenant-a",
            p_name: null,
            p_set_logo: true,
            p_logo_url: null,
        });
    });

    it("passes the auth refusal through without saving", async () => {
        state.caller = { ok: false, response: NextResponse.json({ error: "This action requires an administrator." }, { status: 403 }) };
        const res = await PATCH(patch({ name: "Bags" }));
        expect(res.status).toBe(403);
        expect(state.rpc).not.toHaveBeenCalled();
    });

    it("refuses bad input before the database", async () => {
        const cases: [unknown, number][] = [
            ["{not json", 400],
            [{ name: 42 }, 400],
            [{}, 422],
            [{ name: "   " }, 422],
            [{ name: "x".repeat(121) }, 422],
            [{ logo_url: "javascript:alert(1)" }, 422],
            [{ logo_url: "data:image/png;base64,AAAA" }, 422],
        ];
        for (const [body, status] of cases) {
            const res = await PATCH(patch(body));
            expect(res.status, JSON.stringify(body)).toBe(status);
        }
        expect(state.rpc).not.toHaveBeenCalled();
        const ok = await PATCH(patch({ name: "x".repeat(120) }));
        expect(ok.status).toBe(200);
    });

    it("says why a name is refused, so the screen can say it", async () => {
        await expect((await PATCH(patch({ name: "x".repeat(121) }))).json()).resolves.toMatchObject({
            success: false,
            reason: "name_too_long",
            max: 120,
        });
        await expect((await PATCH(patch({ name: "  " }))).json()).resolves.toMatchObject({ success: false, reason: "name_empty" });
        expect(state.rpc).not.toHaveBeenCalled();
    });

    it("takes any name sign-up took", async () => {
        const res = await PATCH(patch({ name: "ب".repeat(SHOP_NAME_MAX) }));
        expect(res.status).toBe(200);
    });

    it("answers 423 for a paused shop without saving", async () => {
        state.blocked = true;
        const res = await PATCH(patch({ name: "Bags" }));
        expect(res.status).toBe(423);
        expect(state.rpc).not.toHaveBeenCalled();
    });

    it("tells the shop it has no store yet when there is no store config", async () => {
        state.rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "no_store_config" } });
        const res = await PATCH(patch({ name: "Bags" }));
        expect(res.status).toBe(409);
        await expect(res.json()).resolves.toMatchObject({ success: false, code: "no_store_config" });
    });

    it("maps the paused-shop trigger and other refusals", async () => {
        state.rpc.mockResolvedValue({
            data: null,
            error: { code: "P0001", message: "Tenant is paused", hint: "TENANT_PAUSED:storefront_writes" },
        });
        expect((await PATCH(patch({ name: "Bags" }))).status).toBe(423);
        state.rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "the shop name is empty" } });
        expect((await PATCH(patch({ name: "Bags" }))).status).toBe(422);
        state.rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "shop not found" } });
        expect((await PATCH(patch({ name: "Bags" }))).status).toBe(404);
    });

    it("reports any other failure, or an answer it cannot read, as a 500", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        state.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "function not found" } });
        expect((await PATCH(patch({ name: "Bags" }))).status).toBe(500);
        state.rpc.mockResolvedValue({ data: { saved: true }, error: null });
        expect((await PATCH(patch({ name: "Bags" }))).status).toBe(500);
        expect(log).toHaveBeenCalledTimes(2);
        log.mockRestore();
    });
});
