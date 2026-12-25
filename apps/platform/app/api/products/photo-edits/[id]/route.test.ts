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

const TRY = "33333333-3333-4333-8333-333333333333";
const decide = async (body: unknown, { id = TRY, token = "good" } = {}) => {
    const request = new NextRequest(`http://x/api/products/photo-edits/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
    });
    const res = await POST(request, { params: Promise.resolve({ id }) });
    return { status: res.status, body: await res.json() };
};
const says = (data: unknown) => db.rpc.mockResolvedValueOnce({ data, error: null });

beforeEach(() => {
    vi.clearAllMocks();
    db.rpc.mockReset();
    later.length = 0;
    locked.is = false;
});

// AI_PHOTO_TENANT_IDS is not set in this file: a choice still counts where the tool is off by now.
describe("POST /api/products/photo-edits/[id]", () => {
    it("puts the new photo on the product, says what it cost, and lets the other tries go", async () => {
        says({ ok: true, fee_iqd: 100, free_left: 0, pack_left: 7, drop: ["a", "b"] });
        expect(await decide({ action: "keep" })).toEqual({ status: 200, body: { feeIqd: 100, freeLeft: 0, packLeft: 7 } });
        expect(db.rpc).toHaveBeenCalledWith("keep_photo_edits", { p_tenant: "shop-1", p_ids: [TRY] });
        expect(deleteAiPhotos).not.toHaveBeenCalled();
        await Promise.all(later.map((task) => task()));
        expect(deleteAiPhotos).toHaveBeenCalledWith(["a", "b"]);
    });

    it("turns the new photos down, or brings the merchant's own one back", async () => {
        says({ ok: true, drop: ["a"] });
        expect(await decide({ action: "dismiss" })).toEqual({ status: 200, body: {} });
        says({ ok: true });
        expect(await decide({ action: "restore" })).toEqual({ status: 200, body: {} });
        expect(db.rpc.mock.calls.map(([name]) => name)).toEqual(["dismiss_photo_edit", "restore_photo_edit"]);
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(deleteAiPhotos).mock.calls).toEqual([[["a"]], [[]]]);
    });

    it.each([["keep", "gone"], ["keep", "not_ready"], ["keep", "wallet"], ["restore", "gone"], ["restore", "changed"]])(
        "passes the database's no on and deletes nothing: %s, %s",
        async (action, why) => {
            says({ ok: false, why });
            expect(await decide({ action })).toEqual({ status: 409, body: { error: `Photo edit refused: ${why}`, code: why } });
            expect(later).toHaveLength(0);
        },
    );

    it("refuses a stranger, a locked shop, a member who may not edit products, and a broken request", async () => {
        expect((await decide({ action: "keep" }, { token: "bad" })).status).toBe(401);
        locked.is = true;
        expect((await decide({ action: "keep" })).status).toBe(402);
        locked.is = false;
        vi.mocked(callerHasPermission).mockResolvedValueOnce({ ok: false, response: NextResponse.json({ success: false }, { status: 403 }) });
        expect((await decide({ action: "keep" })).status).toBe(403);
        expect((await decide({ action: "sell" })).status).toBe(400);
        expect((await decide({ action: "keep" }, { id: "1" })).status).toBe(400);
        expect(db.rpc).not.toHaveBeenCalled();
    });
});
