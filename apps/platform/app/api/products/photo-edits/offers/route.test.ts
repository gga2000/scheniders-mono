// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const caller = vi.hoisted(() => ({ ok: true, tenantId: "shop-1", userId: "user-1", role: "admin", readOnly: false }));
vi.mock("@/lib/auth/require-request-caller", () => ({ requireRequestCaller: async () => caller }));
vi.mock("@/lib/auth/require-metered-caller", () => ({ requireMeteredCaller: async () => caller }));
vi.mock("@/lib/auth/caller-has-permission", () => ({ callerHasPermission: async () => ({ ok: true }) }));
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (task: () => unknown) => later.push(task) }));
vi.mock("@/lib/product-photos/ai/offered", async (original) => ({ ...(await original<typeof import("@/lib/product-photos/ai/offered")>()), photosOn: vi.fn(() => true) }));
vi.mock("@/lib/product-photos/ai/provider", () => ({ photoAi: () => ({ name: "muse", token: "t" }) }));
vi.mock("@/lib/product-photos/ai/files", () => ({ isOurPhoto: (url: string) => url.startsWith("https://ours.test/"), deleteAiPhotos: vi.fn() }));
vi.mock("@/lib/product-photos/ai/make-photo", async (original) => ({ ...(await original<typeof import("@/lib/product-photos/ai/make-photo")>()), makePhoto: vi.fn() }));
const db = vi.hoisted(() => ({ rpc: vi.fn(), look: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ createTypedSupabaseServiceClient: () => db }));
vi.mock("@/lib/product-photos/ai/records", async (original) => ({ ...(await original<typeof import("@/lib/product-photos/ai/records")>()), readShopLook: async () => null }));

import { makePhoto } from "@/lib/product-photos/ai/make-photo";
import { photosOn } from "@/lib/product-photos/ai/offered";
import { GET, POST } from "./route";

const [ID, SET, A, B] = ["3", "4", "5", "6"].map((d) => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`);
const products = [{ productId: A, photoUrl: "https://ours.test/a.jpg" }, { productId: B, photoUrl: "https://ours.test/b.jpg" }];
const start = async (over: object = {}) => {
    const res = await POST(new NextRequest("http://x/api", { method: "POST", body: JSON.stringify({ id: ID, setId: SET, products, ...over }) }));
    return { status: res.status, body: await res.json() };
};

beforeEach(() => {
    vi.clearAllMocks();
    later.length = 0;
    caller.role = "admin";
    db.rpc.mockResolvedValue({ data: { ok: true, run: true, product: A, photos: ["https://ours.test/a.jpg", "https://ours.test/b.jpg"] }, error: null });
});

describe("the picture of an offer", () => {
    it("is made after the answer, of every product's photo as the database has it", async () => {
        expect((await start({ place: "stone", fix: "color" })).status).toBe(202);
        expect(db.rpc).toHaveBeenCalledWith("start_offer_photo", expect.objectContaining({ p_tenant: "shop-1", p_id: ID, p_set: SET, p_fix: "color", p_photos: [{ product: A, photo: products[0].photoUrl }, { product: B, photo: products[1].photoUrl }] }));
        expect(makePhoto).not.toHaveBeenCalled();
        for (const task of later) await task();
        expect(vi.mocked(makePhoto).mock.calls[0][1]).toMatchObject({ id: ID, productId: A, look: "stone", sourceUrl: "https://ours.test/a.jpg", others: ["https://ours.test/b.jpg"], fix: "color" });
    });

    it("sent twice is made once", async () => {
        db.rpc.mockResolvedValue({ data: { ok: true, run: false, status: "working" }, error: null });
        expect((await start()).status).toBe(202);
        expect(later).toHaveLength(0);
    });

    it("opens no address but ours, and is for a shop's admins where the tool is on", async () => {
        expect((await start({ products: [products[0], { ...products[1], photoUrl: "https://elsewhere.test/b.jpg" }] })).body.code).toBe("gone");
        expect((await start({ products: [products[0]] })).status).toBe(400);
        caller.role = "employee";
        expect((await start()).status).toBe(403);
        expect(await (await GET(new NextRequest("http://x/api"))).json()).toEqual({ open: false, mayCreate: false, offers: [], pictures: [] });
        caller.role = "admin";
        vi.mocked(photosOn).mockReturnValueOnce(false);
        expect((await start()).body.code).toBe("off");
        expect(db.rpc).not.toHaveBeenCalled();
    });
});
