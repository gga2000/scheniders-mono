// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const locked = vi.hoisted(() => ({ is: false }));
vi.mock("@/lib/billing/lock-refusal", async () => {
    const { NextResponse } = await import("next/server");
    return { billingLockRefusal: async () => (locked.is ? NextResponse.json({ code: "billing_locked" }, { status: 402 }) : null) };
});
const look = vi.hoisted(() => ({ is: null as object | null }));
const db = vi.hoisted(() => ({
    rpc: vi.fn(),
    upsert: vi.fn(async () => ({ error: null })),
    from: () => ({ upsert: db.upsert, select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: look.is, error: null }) }) }) }),
}));
vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async (token: string) => (token === "good" ? { user: { id: "user-1" }, error: null } : { user: null, error: "bad" }),
    createTypedSupabaseServiceClient: () => db,
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: async () => ({ ok: true, tenantId: SHOP, role: "employee", platformAdmin: false, readOnly: false }),
}));
vi.mock("@/lib/auth/caller-has-permission", () => ({ callerHasPermission: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/rate-limit", () => ({
    consumeRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 })),
    rateLimitHeaders: () => ({}),
}));
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (task: () => unknown) => later.push(task) }));
vi.mock("@/lib/product-photos/ai/make-many", () => ({ makePhotos: vi.fn(async () => undefined) }));

import { env } from "@/lib/env";
import { makePhotos } from "@/lib/product-photos/ai/make-many";
import { POST as saveLook } from "../look/route";
import { POST } from "./route";

const SHOP = "11111111-1111-4111-8111-111111111111";
const FOLDER = "https://test.supabase.co/storage/v1/object/public/product-images/gallery/22222222-2222-4222-8222-222222222222";
const photo = (n: number, photoUrl = `${FOLDER}/${n}.jpg`) => ({ id: `33333333-3333-4333-8333-33333333333${n}`, productId: `22222222-2222-4222-8222-22222222222${n}`, photoUrl });
const send = (route: typeof POST, body: unknown) =>
    route(new NextRequest("http://x/api/products/photo-edits/many", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer good" }, body: JSON.stringify(body) }));

const before = { ...env };
beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse("2026-12-25T09:00:00Z"), toFake: ["Date"] });
    vi.clearAllMocks();
    later.length = 0;
    locked.is = false;
    look.is = null;
    db.rpc.mockImplementation(async (_name: string, { p_photos }: { p_photos: { id: string; photo: string }[] }) => ({ data: p_photos.map(({ id, photo: url }) => ({ id, ok: true, run: true, status: "working", source_url: url })), error: null }));
    Object.assign(env, { AI_PHOTO_TENANT_IDS: SHOP, AI_PHOTO_PROVIDER: undefined, GEMINI_API_KEY: "google-key" });
});
afterEach(() => {
    vi.useRealTimers();
    Object.assign(env, before);
});

describe("POST /api/products/photo-edits/many", () => {
    it("opens all photos in one call, answers, and then makes them", async () => {
        const response = await send(POST, { photos: [photo(1), photo(2)], background: "sage" });
        expect([response.status, await response.json()]).toEqual([202, { refused: [] }]);
        expect(db.rpc.mock.calls).toEqual([["start_photo_edits", expect.objectContaining({ p_tenant: SHOP, p_background: "sage", p_look: "clean", p_season_ends: undefined })]]);
        expect(makePhotos).not.toHaveBeenCalled();
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(makePhotos).mock.calls[0][1]).toMatchObject([{ id: photo(1).id, look: "clean", background: "sage", tenantId: SHOP }, { id: photo(2).id }]);
    });

    it("tells why some were not started, and makes only the others", async () => {
        db.rpc.mockResolvedValueOnce({ data: [{ id: photo(1).id, ok: false, why: "month" }], error: null });
        const response = await send(POST, { photos: [photo(1), photo(2, "https://elsewhere.test/a.jpg")], background: "studio" });
        expect((await response.json()).refused.sort()).toEqual(["gone", "month"]);
        expect(later).toHaveLength(0);
    });

    it("draws the shop's own place", async () => {
        look.is = { background: "rose", place: "words", words: "يم الشط", turn: 0, feel: "pro" };
        await send(POST, { photos: [photo(1)], background: "rose", look: "auto" });
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(makePhotos).mock.calls[0][1]).toMatchObject([{ look: "words", words: "يم الشط", feel: "pro" }]);
    });

    it("reads the last day of a season from its own calendar, and refuses one that is over", async () => {
        await send(POST, { photos: [photo(1)], background: "studio", season: "winter" });
        expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_look: "winter", p_season_ends: "2027-03-01" });
        const late = await send(POST, { photos: [photo(1)], background: "studio", season: "eid" });
        expect((await late.json()).code).toBe("season");
        expect(db.rpc).toHaveBeenCalledOnce();
    });

    it("refuses more than fifty, a locked shop, and a shop without the tool", async () => {
        expect((await send(POST, { photos: Array.from({ length: 51 }, () => photo(1)), background: "studio" })).status).toBe(400);
        locked.is = true;
        expect((await send(POST, { photos: [photo(1)], background: "studio" })).status).toBe(402);
        locked.is = false;
        env.AI_PHOTO_TENANT_IDS = undefined;
        expect((await (await send(POST, { photos: [photo(1)], background: "studio" })).json()).code).toBe("off");
        expect(db.rpc).not.toHaveBeenCalled();
    });
});

describe("POST /api/products/photo-edits/look", () => {
    const mine = { background: "sand", place: "words", words: "يم الشباك", turn: 2, feel: "pro" };

    it("keeps the look for the caller's own shop", async () => {
        const response = await send(saveLook, { ...mine, tenant_id: "another" });
        expect(await response.json()).toEqual({ shopLook: mine });
        expect(db.upsert).toHaveBeenCalledWith(expect.objectContaining({ ...mine, tenant_id: SHOP, updated_by: "user-1" }));
    });

    it("refuses a place it does not know, and a shop without the tool", async () => {
        expect((await send(saveLook, { ...mine, place: "moon", words: null })).status).toBe(400);
        env.AI_PHOTO_TENANT_IDS = undefined;
        expect((await send(saveLook, mine)).status).toBe(409);
        expect(db.upsert).not.toHaveBeenCalled();
    });
});
