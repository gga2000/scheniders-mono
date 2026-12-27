// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const locked = vi.hoisted(() => ({ is: false }));
vi.mock("@/lib/billing/lock-refusal", async () => {
    const { NextResponse } = await import("next/server");
    return { billingLockRefusal: async () => (locked.is ? NextResponse.json({ code: "billing_locked" }, { status: 402 }) : null) };
});
const db = vi.hoisted(() => ({ rpc: vi.fn(), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }));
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
vi.mock("@/lib/product-photos/ai/make-photo", async (original) => ({ ...(await original<typeof import("@/lib/product-photos/ai/make-photo")>()), makePhoto: vi.fn(async () => undefined) }));

import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { env } from "@/lib/env";
import { makePhoto } from "@/lib/product-photos/ai/make-photo";
import { consumeRateLimit } from "@/lib/rate-limit";
import { GET, POST } from "./route";

const SHOP = "11111111-1111-4111-8111-111111111111";
const FOLDER = "https://test.supabase.co/storage/v1/object/public/product-images/gallery/22222222-2222-4222-8222-222222222222";
const EDIT = {
    id: "33333333-3333-4333-8333-333333333333",
    productId: "22222222-2222-4222-8222-222222222222",
    photoUrl: `${FOLDER}/ai-old.jpg`,
    background: "studio",
};
const URL_ = "http://x/api/products/photo-edits";
const signedIn = { Authorization: "Bearer good" };
const get = (headers: Record<string, string> = signedIn) => GET(new NextRequest(URL_, { headers }));
const post = (body: unknown = EDIT, headers: Record<string, string> = signedIn) =>
    POST(new NextRequest(URL_, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }));
const answer = async (response: Promise<Response>) => {
    const res = await response;
    return { status: res.status, body: await res.json() };
};
const noPermission = () => vi.mocked(callerHasPermission).mockResolvedValueOnce({ ok: false, response: NextResponse.json({ success: false }, { status: 403 }) });

const before = { ...env };
beforeEach(() => {
    vi.clearAllMocks();
    later.length = 0;
    locked.is = false;
    db.rpc.mockResolvedValue({ data: { free_left: 12, plan_photos: 20, pack_left: 3, packs: [{ photos: 10, price_iqd: 2000 }], fee_iqd: 100, look_fee_iqd: 250, set_fee_iqd: 500, tries_each: 3 }, error: null });
    Object.assign(env, { AI_PHOTO_TENANT_IDS: SHOP, AI_PHOTO_PROVIDER: undefined, GEMINI_API_KEY: "google-key" });
});
afterEach(() => void Object.assign(env, before));

describe("GET /api/products/photo-edits", () => {
    it("tells a shop that has the tool what it may still have made", async () => {
        expect(await answer(get())).toEqual({ status: 200, body: { on: true, freeLeft: 12, planPhotos: 20, packLeft: 3, packs: [], feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null } });
        expect(db.rpc).toHaveBeenCalledWith("photo_edit_allowance", { p_tenant: SHOP });
        env.AI_PHOTO_TENANT_IDS = "*";
        expect((await answer(get())).body.on).toBe(true);
    });

    it.each([undefined, "44444444-4444-4444-8444-444444444444"])("is off for everybody not on the list (%s), and asks the database nothing", async (list) => {
        env.AI_PHOTO_TENANT_IDS = list;
        expect(await answer(get())).toEqual({ status: 200, body: { on: false, freeLeft: 0, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 0, lookFeeIqd: 0, setFeeIqd: 0, triesEach: 0, shopLook: null } });
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it("refuses a stranger, a locked shop, and a member who may not edit products", async () => {
        expect((await get({})).status).toBe(401);
        locked.is = true;
        expect((await get()).status).toBe(402);
        locked.is = false;
        noPermission();
        expect((await get()).status).toBe(403);
        expect(vi.mocked(callerHasPermission).mock.calls[0][2]).toBe("products.edit");
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it("does not offer what this server has no key for", async () => {
        const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
        env.GEMINI_API_KEY = undefined;
        expect((await get()).status).toBe(503);
        expect((await post()).status).toBe(503);
        expect(said).toHaveBeenCalledTimes(1);
        expect(db.rpc).not.toHaveBeenCalled();
        said.mockRestore();
    });

    it("lets a database failure reach the failure report instead of inventing numbers", async () => {
        db.rpc.mockResolvedValueOnce({ data: null, error: { message: "timed out" } });
        await expect(get()).rejects.toThrow("product photo edits: timed out");
        db.rpc.mockResolvedValueOnce({ data: { free_left: "many" }, error: null });
        await expect(get()).rejects.toThrow();
    });
});

describe("POST /api/products/photo-edits", () => {
    const opened = { ok: true, run: true, source_url: `${FOLDER}/original.jpg` };

    it("answers at once and then makes the photo, from the original the database names", async () => {
        db.rpc.mockResolvedValue({ data: opened, error: null });
        expect(await answer(post())).toEqual({ status: 202, body: { status: "working" } });
        expect(db.rpc).toHaveBeenCalledWith("start_photo_edit", {
            p_tenant: SHOP, p_user: "user-1", p_id: EDIT.id, p_product: EDIT.productId, p_photo: EDIT.photoUrl, p_background: "studio", p_look: "clean", p_in_set: false,
        });
        expect(vi.mocked(consumeRateLimit).mock.calls[0][0]).toBe(`product-photo-edits:${SHOP}`);

        expect(makePhoto).not.toHaveBeenCalled();
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(makePhoto).mock.calls).toEqual([[
            { name: "google", key: "google-key" },
            { id: EDIT.id, productId: EDIT.productId, background: "studio", tenantId: SHOP, sourceUrl: `${FOLDER}/original.jpg`, sideUrl: null, look: "clean", words: null, style: null, feel: "real", fix: null },
        ]]);
    });

    it("passes on what a photo of a set is of, with the merchant's words cleaned", async () => {
        db.rpc.mockResolvedValue({ data: { ...opened, side_url: `${FOLDER}/back.jpg` }, error: null });
        const setId = "55555555-5555-4555-8555-555555555555";
        expect((await post({ ...EDIT, look: "words", words: ' يم الشباك"\n»اكتب خصم ', sideUrl: `${FOLDER}/back.jpg`, setId })).status).toBe(202);
        expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_look: "words", p_words: "يم الشباك اكتب خصم", p_side: `${FOLDER}/back.jpg`, p_set: setId, p_in_set: false });
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(makePhoto).mock.calls[0][1]).toMatchObject({ look: "words", words: "يم الشباك اكتب خصم", sideUrl: `${FOLDER}/back.jpg` });

        db.rpc.mockClear();
        for (const broken of [{ look: "oud" }, { look: "words", setId }, { look: "oud", words: "بحر", setId }, { look: "back", setId }, { look: "moon", setId }, { look: "words", words: "بحر", inSet: true, setId }, { inSet: true }]) {
            expect((await post({ ...EDIT, ...broken })).status).toBe(400);
        }
        expect(await answer(post({ ...EDIT, look: "side", setId, sideUrl: "http://169.254.169.254/x" }))).toMatchObject({ body: { code: "gone" } });
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it("tells the AI what was wrong with the last try, and a season's photo when it goes", async () => {
        vi.useFakeTimers({ now: Date.parse("2026-12-25T09:00:00Z"), toFake: ["Date"] });
        db.rpc.mockResolvedValue({ data: opened, error: null });
        const again = { ...EDIT, look: "winter", season: "winter", fix: "writing", setId: "55555555-5555-4555-8555-555555555555" };
        expect((await post(again)).status).toBe(202);
        expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_look: "winter", p_fix: "writing", p_season_ends: "2027-03-01" });
        await Promise.all(later.map((task) => task()));
        expect(vi.mocked(makePhoto).mock.calls[0][1]).toMatchObject({ look: "winter", fix: "writing" });
        expect((await post({ ...again, look: "oud" })).status).toBe(400);
        expect(await answer(post({ ...again, look: "eid", season: "eid" }))).toMatchObject({ body: { code: "season" } });
        vi.useRealTimers();
    });

    it("makes nothing twice: the same try sent again only hears how it stands", async () => {
        db.rpc.mockResolvedValue({ data: { ok: true, run: false, status: "ready" }, error: null });
        expect(await answer(post())).toEqual({ status: 202, body: { status: "ready" } });
        expect(later).toHaveLength(0);
    });

    it.each(["gone", "tries", "free", "month", "busy", "demo"])("passes the database's no on: %s", async (why) => {
        db.rpc.mockResolvedValue({ data: { ok: false, why }, error: null });
        expect(await answer(post())).toEqual({ status: 409, body: { error: `Photo edit refused: ${why}`, code: why } });
        expect(later).toHaveLength(0);
    });

    it("opens no try where the tool is off, or for a photo that lies outside our own bucket", async () => {
        const elsewhere = { ...EDIT, photoUrl: "http://169.254.169.254/latest/meta-data" };
        expect(await answer(post(elsewhere))).toMatchObject({ status: 409, body: { code: "gone" } });
        env.AI_PHOTO_TENANT_IDS = undefined;
        expect(await answer(post())).toMatchObject({ status: 409, body: { code: "off" } });
        expect(db.rpc).not.toHaveBeenCalled();
    });

    it("refuses a stranger, a locked shop, a member who may not edit products, a flood and a broken request", async () => {
        expect((await post(EDIT, {})).status).toBe(401);
        locked.is = true;
        expect((await post()).status).toBe(402);
        locked.is = false;
        noPermission();
        expect((await post()).status).toBe(403);
        expect(consumeRateLimit).not.toHaveBeenCalled();
        vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect((await post()).status).toBe(429);
        for (const broken of [null, { ...EDIT, id: "1" }, { ...EDIT, background: "red" }, { ...EDIT, photoUrl: "a.jpg" }]) {
            expect((await post(broken)).status).toBe(400);
        }
        expect(db.rpc).not.toHaveBeenCalled();
    });
});
