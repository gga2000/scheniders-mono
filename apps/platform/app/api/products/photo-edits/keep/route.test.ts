// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
    resolveActiveTenant: async () => ({ ok: true, tenantId: "shop-1", role: "employee", platformAdmin: false, readOnly: false }),
}));
vi.mock("@/lib/auth/caller-has-permission", () => ({ callerHasPermission: vi.fn(async () => ({ ok: true })) }));
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (task: () => unknown) => later.push(task) }));
vi.mock("@/lib/product-photos/ai/files", () => ({ deleteAiPhotos: vi.fn(async () => undefined) }));

import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { deleteAiPhotos } from "@/lib/product-photos/ai/files";
import { POST } from "./route";

const IDS = ["33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"];
const keep = async (body: unknown, token = "good") => {
    const request = new NextRequest("http://x/api/products/photo-edits/keep", {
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
    later.length = 0;
    locked.is = false;
});

describe("POST /api/products/photo-edits/keep", () => {
    it("puts the ticked photos on the product, says what they cost, and lets the others go", async () => {
        db.rpc.mockResolvedValueOnce({ data: { ok: true, fee_iqd: 350, free_left: 0, pack_left: 7, drop: ["a"] }, error: null });
        expect(await keep({ ids: IDS })).toEqual({ status: 200, body: { feeIqd: 350, freeLeft: 0, packLeft: 7 } });
        expect(db.rpc).toHaveBeenCalledWith("keep_photo_edits", { p_tenant: "shop-1", p_ids: IDS });
        await Promise.all(later.map((task) => task()));
        expect(deleteAiPhotos).toHaveBeenCalledWith(["a"]);
    });

    it("passes the database's no on and deletes nothing", async () => {
        db.rpc.mockResolvedValueOnce({ data: { ok: false, why: "wallet" }, error: null });
        expect(await keep({ ids: IDS })).toMatchObject({ status: 409, body: { code: "wallet" } });
        expect(later).toHaveLength(0);
    });

    it("refuses a stranger, a locked shop, a member who may not edit products, and a broken request", async () => {
        expect((await keep({ ids: IDS }, "bad")).status).toBe(401);
        locked.is = true;
        expect((await keep({ ids: IDS })).status).toBe(402);
        locked.is = false;
        vi.mocked(callerHasPermission).mockResolvedValueOnce({ ok: false, response: NextResponse.json({ success: false }, { status: 403 }) });
        expect((await keep({ ids: IDS })).status).toBe(403);
        for (const broken of [null, {}, { ids: [] }, { ids: ["1"] }]) expect((await keep(broken)).status).toBe(400);
        expect(db.rpc).not.toHaveBeenCalled();
    });
});
