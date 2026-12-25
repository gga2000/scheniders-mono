// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const member = vi.hoisted(() => ({ role: "admin" }));
const locked = vi.hoisted(() => ({ is: false }));
vi.mock("@/lib/billing/lock-refusal", async () => {
    const { NextResponse } = await import("next/server");
    return { billingLockRefusal: async () => (locked.is ? NextResponse.json({ code: "billing_locked" }, { status: 402 }) : null) };
});
const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async (token: string) => (token === "good" ? { user: { id: "user-1" }, error: null } : { user: null, error: "bad" }),
    createTypedSupabaseServiceClient: () => db,
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: async () => ({ ok: true, tenantId: "shop-1", role: member.role, platformAdmin: false, readOnly: false }),
}));

const env = vi.hoisted((): { AI_PHOTO_TENANT_IDS?: string } => ({}));
vi.mock("@/lib/env", () => ({ env }));

import { POST } from "./route";

const PACK = { id: "33333333-3333-4333-8333-333333333333", photos: 30 };
const buy = async (body: unknown, token = "good") => {
    const request = new NextRequest("http://x/api/products/photo-edits/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
    });
    const res = await POST(request);
    return { status: res.status, body: await res.json() };
};

beforeEach(() => {
    vi.clearAllMocks();
    db.rpc.mockReset();
    member.role = "admin";
    env.AI_PHOTO_TENANT_IDS = "shop-1";
    locked.is = false;
});

describe("POST /api/products/photo-edits/packs", () => {
    it("buys the pack once for its id, in the caller's own shop", async () => {
        db.rpc.mockResolvedValueOnce({ data: { ok: true, pack_left: 33 }, error: null });
        expect(await buy({ ...PACK, tenantId: "shop-2" })).toEqual({ status: 200, body: { packLeft: 33 } });
        expect(db.rpc).toHaveBeenCalledWith("buy_photo_pack", { p_tenant: "shop-1", p_user: "user-1", p_id: PACK.id, p_photos: 30 });
    });

    it("passes the database's no on", async () => {
        db.rpc.mockResolvedValueOnce({ data: { ok: false, why: "wallet" }, error: null });
        expect(await buy(PACK)).toMatchObject({ status: 409, body: { code: "wallet" } });
    });

    it("sells nothing to a stranger, an employee, a locked shop, one without the tool, or for a broken request", async () => {
        expect((await buy(PACK, "bad")).status).toBe(401);
        member.role = "employee";
        expect((await buy(PACK)).status).toBe(403);
        member.role = "admin";
        locked.is = true;
        expect((await buy(PACK)).status).toBe(402);
        locked.is = false;
        env.AI_PHOTO_TENANT_IDS = undefined;
        expect(await buy(PACK)).toMatchObject({ status: 409, body: { code: "off" } });
        for (const broken of [null, {}, { ...PACK, photos: 0 }, { ...PACK, id: "1" }]) expect((await buy(broken)).status).toBe(400);
        expect(db.rpc).not.toHaveBeenCalled();
    });
});
