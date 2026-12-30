import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoEditRefused } from "./edit-calls";
import { PhotoQueue, TRY_AGAIN_MS, type PhotoStorage, type PhotoWork, type WaitingPhoto } from "./queue";
import { canTakeCode, productForCode, searchShelf, toShelfProduct, type ShelfRow } from "./shelf";
import { fitInside, framedSquare } from "./shrink";
import { photosWaitingKey } from "./waiting-key";

const row = (over: Partial<ShelfRow>): ShelfRow => ({
    id: "p1", name: "عطر", short_name: null, sku: null, barcode: null, image_url: null, gallery_urls: [], price: 0, box_slots: null, product_images: [{ count: 0 }], product_variants: [], ...over,
});

describe("the shelf", () => {
    it("counts the main photo, the strip and imported links, a repeated main photo once", () => {
        expect(toShelfProduct(row({})).photos).toBe(0);
        expect(toShelfProduct(row({ image_url: " " })).photos).toBe(0);
        expect(toShelfProduct(row({ image_url: "m", gallery_urls: ["m", "a", ""], product_images: [{ count: 2 }] })).photos).toBe(4);
    });

    it("finds a product by its own code or a size's, UPC and EAN spellings alike", () => {
        const products = [
            toShelfProduct(row({ id: "a", barcode: "036000291452" })),
            toShelfProduct(row({ id: "b", product_variants: [{ name: "M", sku: null, barcode: " ABC-1 " }] })),
        ];
        expect(productForCode(products, "0036000291452")?.id).toBe("a");
        expect(productForCode(products, "abc-1")?.id).toBe("b");
        expect(productForCode(products, "999")).toBeNull();
        expect(productForCode(products, " ")).toBeNull();
    });

    it("keeps a new code only on a product that has none and no sizes", () => {
        expect(canTakeCode(toShelfProduct(row({})))).toBe(true);
        expect(canTakeCode(toShelfProduct(row({ barcode: "1" })))).toBe(false);
        expect(canTakeCode(toShelfProduct(row({ product_variants: [{ name: "M", sku: null, barcode: null }] })))).toBe(false);
    });

    it("lists products without a photo first and folds Arabic spellings", () => {
        const list = [toShelfProduct(row({ id: "a", name: "حقيبة", image_url: "x" })), toShelfProduct(row({ id: "b", name: "حقيبة جلد" })), toShelfProduct(row({ id: "c", name: "ساعة" }))];
        expect(searchShelf(list, "حقيبه").map((p) => p.id)).toEqual(["b", "a"]);
        expect(searchShelf(list, "").map((p) => p.id)).toEqual(["b", "c", "a"]);
    });
});

describe("photo sizes", () => {
    it("makes a large photo smaller and leaves a small one", () => {
        expect(fitInside({ width: 4000, height: 3000 }, 1600)).toEqual({ width: 1600, height: 1200 });
        expect(fitInside({ width: 800, height: 600 }, 1600)).toEqual({ width: 800, height: 600 });
    });

    it("takes what the frame shows, in a tall box and in a wide one", () => {
        expect(framedSquare({ width: 1440, height: 2560 }, { width: 390, height: 500 })).toEqual({ x: 0, y: 560, side: 1440 });
        // The picture's width fills the 390 px box; the frame is only 195 px of it.
        expect(framedSquare({ width: 1440, height: 2560 }, { width: 390, height: 195 })).toEqual({ x: 360, y: 920, side: 720 });
        expect(framedSquare({ width: 0, height: 0 }, { width: 390, height: 500 }).side).toBe(0);
    });
});

describe("the photo queue", () => {
    const scope = { userId: "u", tenantId: "t" };
    const blob = new Blob(["x"]);
    const inMemory = (start: WaitingPhoto[] = []) => {
        const kept = new Map(start.map((p) => [p.id, p]));
        const storage: PhotoStorage = { all: async () => [...kept.values()], put: async (p) => void kept.set(p.id, p), remove: async (id) => void kept.delete(id) };
        return { kept, storage };
    };
    const queueWith = (send: PhotoWork["send"], storage: PhotoStorage, improve: PhotoWork["improve"] = async () => undefined) => new PhotoQueue({ send, improve }, storage, (run) => run());
    const left = (over: Partial<WaitingPhoto>): WaitingPhoto => ({ ...scope, id: "old", productId: "p", blob, takenAt: 1, held: false, refused: false, ...over });

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        window.localStorage.clear();
    });

    it("holds a product's photos until it is left, then sends them in order", async () => {
        const sent: string[] = [];
        const { kept, storage } = inMemory();
        const queue = queueWith(async (p) => void sent.push(p.id), storage);
        await queue.open(scope);
        const [a] = await queue.add("p", [blob], { held: true });
        const [b] = await queue.add("p", [blob], { held: true });
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual([]);
        expect(kept.size).toBe(2);
        await queue.release();
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual([a.id, b.id]);
        expect(kept.size).toBe(0);
        expect(window.localStorage.getItem(photosWaitingKey(scope))).toBeNull();
    });

    it("keeps a photo that got no answer and sends it later", async () => {
        let up = false;
        const sent: string[] = [];
        const { kept, storage } = inMemory();
        const queue = queueWith(async (p) => {
            if (!up) throw new TypeError("Failed to fetch");
            sent.push(p.id);
        }, storage);
        await queue.open(scope);
        await queue.add("p", [blob, blob]);
        await vi.advanceTimersByTimeAsync(0);
        expect(kept.size).toBe(2);
        expect(queue.snapshot().every((p) => !p.refused)).toBe(true);
        expect(window.localStorage.getItem(photosWaitingKey(scope))).toBe("1");
        up = true;
        await vi.advanceTimersByTimeAsync(TRY_AGAIN_MS);
        expect(sent).toHaveLength(2);
        expect(kept.size).toBe(0);
    });

    it("sets a refused photo aside and goes on with the rest", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        let refuse = true;
        const { kept, storage } = inMemory();
        const queue = queueWith(async (p) => {
            if (refuse && p.productId === "gone") throw new Error("gone");
        }, storage);
        await queue.open(scope);
        await queue.add("gone", [blob]);
        await queue.add("p", [blob]);
        await vi.advanceTimersByTimeAsync(0);
        expect(queue.snapshot()).toMatchObject([{ productId: "gone", refused: true }]);
        refuse = false;
        await queue.tryAgain();
        await vi.advanceTimersByTimeAsync(0);
        expect(kept.size).toBe(0);
    });

    it("takes up what an earlier visit left, and only this person's in this shop", async () => {
        const sent: string[] = [];
        const { kept, storage } = inMemory([left({ held: true }), left({ id: "other", userId: "u2" }), left({ id: "shop2", tenantId: "t2" })]);
        const queue = queueWith(async (p) => void sent.push(p.id), storage);
        await queue.open(scope);
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual(["old"]);
        expect([...kept.keys()]).toEqual(["other", "shop2"]);
    });

    it("asks for the professional photos once every photo is up, on the background chosen", async () => {
        const done: string[] = [];
        const { kept, storage } = inMemory();
        const queue = queueWith(async (p) => void done.push(`up ${p.productId}`), storage, async (p, { background }) => void done.push(`${p.productId} on ${background}`));
        const asked: string[] = [];
        queue.onSent((p) => done.push(`told ${p.productId}`));
        queue.onAsked((p) => asked.push(p.id));
        await queue.open(scope);
        const [a] = await queue.add("a", [blob], { held: true });
        const [b] = await queue.add("a", [blob], { held: true });
        await queue.wish(a.id, "sand");
        await queue.wish(b.id, "white");
        await queue.wish(b.id, null);
        await queue.release();
        // Too late to change it once it is on its way.
        await queue.wish(a.id, null);
        await queue.add("c", [blob], { background: "studio" });
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toEqual(["up a", "told a", "up a", "told a", "up c", "told c", "a on sand", "c on studio"]);
        expect(asked).toHaveLength(2);
        expect(kept.size).toBe(0);
    });

    it("does not send a photo again when only the asking got no answer, and lets later photos past it", async () => {
        let line = true;
        const done: string[] = [];
        const { kept, storage } = inMemory();
        const queue = queueWith(async (p) => void done.push(`up ${p.productId}`), storage, async (p) => {
            if (!line) throw new DOMException("no answer", "TimeoutError");
            done.push(`ask ${p.productId}`);
        });
        await queue.open(scope);
        line = false;
        await queue.add("a", [blob], { background: "studio" });
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toEqual(["up a"]);
        expect([...kept.values()]).toMatchObject([{ refused: false, blob: { size: 0 }, pro: { background: "studio", landed: true } }]);
        await queue.add("b", [blob]);
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toEqual(["up a", "up b"]);

        // The app was closed meanwhile: the next visit asks, and sends nothing twice.
        line = true;
        const next = queueWith(async (p) => void done.push(`up again ${p.productId}`), storage, async (p) => void done.push(`ask ${p.productId}`));
        await next.open(scope);
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toEqual(["up a", "up b", "ask a"]);
        expect(kept.size).toBe(0);
    });

    it("never makes a photo look refused because no professional one is made of it", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const answers: Record<string, Error> = { a: new PhotoEditRefused("month"), b: new Error("HTTP 500") };
        const { kept, storage } = inMemory();
        const queue = queueWith(async () => undefined, storage, async (p) => {
            if (answers[p.productId]) throw answers[p.productId];
        });
        await queue.open(scope);
        for (const product of ["a", "b", "c"]) await queue.add(product, [blob], { background: "studio" });
        await vi.advanceTimersByTimeAsync(0);
        expect(queue.snapshot()).toMatchObject([
            { productId: "a", refused: false, pro: { refused: "month" } },
            { productId: "b", refused: false, pro: { refused: "error" } },
        ]);
        expect(logged).toHaveBeenCalledTimes(1);
        // Nothing is left to send, only something to read: no page has to load the queue for it.
        expect(window.localStorage.getItem(photosWaitingKey(scope))).toBeNull();
        for (const { id } of queue.snapshot()) await queue.drop(id);
        expect(kept.size).toBe(0);
    });

    it("keeps none of a set the phone has no room for", async () => {
        const { kept, storage } = inMemory();
        let puts = 0;
        const queue = queueWith(async () => undefined, { ...storage, put: (p) => (++puts === 2 ? Promise.reject(new DOMException("full", "QuotaExceededError")) : storage.put(p)) });
        await queue.open(scope);
        await expect(queue.add("p", [blob, blob], { held: true })).rejects.toThrow("full");
        expect(kept.size).toBe(0);
        expect(queue.snapshot()).toEqual([]);
    });
});
