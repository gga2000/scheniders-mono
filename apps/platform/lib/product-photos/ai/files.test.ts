// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ remove: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ createTypedSupabaseServiceClient: () => ({ storage }) }));
const report = vi.hoisted(() => ({ reportStep: vi.fn(async () => undefined) }));
vi.mock("./report", () => report);

import { deleteAiPhotos, isOurPhoto, readPhoto } from "./files";

const BUCKET = "https://test.supabase.co/storage/v1/object/public/product-images";
const PRODUCT = "22222222-2222-4222-8222-222222222222";
const TRY = "33333333-3333-4333-8333-333333333333";

const fetched = vi.fn<typeof fetch>();
beforeEach(() => {
    vi.clearAllMocks();
    storage.from.mockReturnValue(storage);
    storage.remove.mockResolvedValue({ error: null });
    vi.stubGlobal("fetch", fetched);
});
afterEach(() => vi.unstubAllGlobals());

describe("isOurPhoto", () => {
    it.each([
        `${BUCKET}/gallery/${PRODUCT}/1.jpg`,
        `${BUCKET}/products/temp-1.webp?t=5`,
        `${BUCKET}/gallery/${PRODUCT}/%D8%B9%D8%B7%D8%B1 1.png`,
    ])("yes: %s", (url) => expect(isOurPhoto(url)).toBe(true));

    it.each([
        ["another host", "https://cdn.example.com/storage/v1/object/public/product-images/a.jpg"],
        ["a host that begins like ours", "https://test.supabase.co.example.com/storage/v1/object/public/product-images/a.jpg"],
        ["our host as a user name", "https://test.supabase.co@example.com/storage/v1/object/public/product-images/a.jpg"],
        ["another of our buckets", "https://test.supabase.co/storage/v1/object/public/tenant-assets/a.jpg"],
        ["a way out of the bucket", `${BUCKET}/../../authenticated/support-shots/a.jpg`],
        ["a hidden way out", `${BUCKET}/%2e%2e/%2E%2e/authenticated/support-shots/a.jpg`],
        ["no address at all", "uploads/a.jpg"],
        ["a picture written out as text", "data:image/png;base64,AAAA"],
    ])("no: %s", (_, url) => expect(isOurPhoto(url)).toBe(false));
});

describe("readPhoto", () => {
    const url = `${BUCKET}/gallery/${PRODUCT}/1.jpg`;

    it("follows no redirect and shows no key", async () => {
        fetched.mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
        expect(await readPhoto(url)).toEqual(new Uint8Array([1, 2, 3]));
        const [asked, init] = fetched.mock.calls[0];
        expect(asked).toBe(url);
        expect(init).toMatchObject({ redirect: "error", signal: expect.any(AbortSignal) });
        expect(init?.headers).toBeUndefined();
    });

    it("stops at a file larger than a photo can be, and at one that is not there", async () => {
        fetched.mockResolvedValueOnce(new Response(new Uint8Array(20_000_001)));
        await expect(readPhoto(url)).rejects.toThrow("too big");
        fetched.mockResolvedValueOnce(new Response("", { status: 400 }));
        await expect(readPhoto(url)).rejects.toThrow("HTTP 400");
    });
});

describe("deleteAiPhotos", () => {
    it("deletes what the AI made and never a merchant's own file", async () => {
        await deleteAiPhotos([
            `${BUCKET}/gallery/${PRODUCT}/ai-${TRY}.jpg`,
            `${BUCKET}/gallery/${PRODUCT}/${TRY}.jpg`,
            `${BUCKET}/products/${PRODUCT}-${TRY}.jpg`,
            `${BUCKET}/gallery/${PRODUCT}/../${PRODUCT}/ai-${TRY}.jpg`,
        ]);
        expect(storage.from).toHaveBeenCalledWith("product-images");
        expect(storage.remove.mock.calls).toEqual([[[`gallery/${PRODUCT}/ai-${TRY}.jpg`]]]);
    });

    it("asks for nothing when there is nothing to delete", async () => {
        await deleteAiPhotos([]);
        await deleteAiPhotos([`${BUCKET}/gallery/${PRODUCT}/${TRY}.jpg`]);
        expect(storage.remove).not.toHaveBeenCalled();
    });

    it("reports a file that stayed behind and stops nothing", async () => {
        storage.remove.mockResolvedValue({ error: { message: "timed out" } });
        await expect(deleteAiPhotos([`${BUCKET}/gallery/${PRODUCT}/ai-${TRY}.jpg`])).resolves.toBeUndefined();
        expect(report.reportStep).toHaveBeenCalledWith("delete", expect.objectContaining({ message: "new photos were not deleted: timed out" }), expect.anything());
    });
});
