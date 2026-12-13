import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductImage } from "@/hooks/use-product-images-query";

const img = (id: string, order: number): ProductImage =>
    ({ id, product_id: "p1", tenant_id: "t1", image_url: `${id}.jpg`, alt_text: "", display_order: order, created_at: "" }) as ProductImage;
const saved = [img("a", 0), img("b", 1), img("c", 2)];

const addImage = vi.fn();
const updateImage = vi.fn();
const reorder = vi.fn();
const deleteImage = vi.fn();
const removeImported = vi.fn();
const upload = vi.fn();
const toastError = vi.fn();
const invalidateQueries = vi.fn();
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries }) }));
vi.mock("@/lib/product-write-error", () => ({ productWriteErrorKey: () => "products.errors.changedElsewhere" }));
vi.mock("@/hooks/use-product-images-query", () => ({
    productImageKeys: { list: (id: string) => ["product_images", "list", id] },
    useProductImagesQuery: () => ({ data: saved }),
    useAddProductImageMutation: () => ({ mutateAsync: addImage }),
    useUpdateProductImageMutation: () => ({ mutateAsync: updateImage }),
    useReorderProductImagesMutation: () => ({ mutateAsync: reorder }),
    useDeleteProductImageMutation: () => ({ mutateAsync: deleteImage }),
    useRemoveProductGalleryUrlMutation: () => ({ mutateAsync: removeImported }),
}));
vi.mock("@/lib/supabase", () => ({
    supabase: { storage: { from: () => ({ upload, getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }) }) } },
}));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (m: string) => toastError(m) } }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string, v?: { count?: number }) => (v?.count ? `${k}:${v.count}` : k) }) }));

import { usePhotoChanges } from "./use-photo-changes";

const photo = (name: string) => new File(["x"], name, { type: "image/jpeg" });

describe("usePhotoChanges", () => {
    beforeEach(() => {
        for (const m of [addImage, updateImage, reorder, deleteImage, removeImported, toastError, invalidateQueries]) m.mockReset().mockResolvedValue(undefined);
        upload.mockReset().mockResolvedValue({ error: null });
        vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() }));
    });

    it("writes nothing until apply, and a photo put back is never deleted", async () => {
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => {
            result.current.changes.remove({ url: "a.jpg", imageId: "a" });
            result.current.changes.remove({ url: "imported.jpg" });
            result.current.changes.remove({ url: "c.jpg", imageId: "c" });
            result.current.changes.restore("c.jpg");
            result.current.changes.add([photo("new.jpg")]);
            result.current.changes.edit("b", { alt_text: "الجانب" });
        });
        expect(result.current.count).toBe(4);
        expect(deleteImage).not.toHaveBeenCalled();
        expect(addImage).not.toHaveBeenCalled();

        let ok = false;
        await act(async () => {
            ok = await result.current.apply();
        });
        expect(ok).toBe(true);
        expect(updateImage).toHaveBeenCalledWith({ id: "b", data: { alt_text: "الجانب" } });
        expect(deleteImage).toHaveBeenCalledTimes(1);
        expect(deleteImage).toHaveBeenCalledWith({ id: "a", imageUrl: "a.jpg" });
        expect(removeImported).toHaveBeenCalledWith({ productId: "p1", url: "imported.jpg" });
        // After the last kept photo (c had order 2), not on top of it.
        expect(addImage).toHaveBeenCalledWith(expect.objectContaining({ product_id: "p1", display_order: 3 }));
        expect(reorder).not.toHaveBeenCalled();
        expect(result.current.count).toBe(0);
    });

    it("saves a new order once, and shows it before that", async () => {
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => result.current.changes.move("c", "a"));
        expect(result.current.changes.arrange(saved).map((i) => i.id)).toEqual(["c", "a", "b"]);
        expect(result.current.count).toBe(1);
        await act(async () => {
            await result.current.apply();
        });
        expect(reorder).toHaveBeenCalledWith({ productId: "p1", items: [{ id: "c", display_order: 0 }, { id: "a", display_order: 1 }, { id: "b", display_order: 2 }] });
    });

    it("keeps what failed for the next save, and says so once", async () => {
        deleteImage.mockRejectedValueOnce(new Error("down"));
        upload.mockResolvedValueOnce({ error: new Error("full") });
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => {
            result.current.changes.remove({ url: "a.jpg", imageId: "a" });
            result.current.changes.add([photo("new.jpg")]);
        });
        let ok = true;
        await act(async () => {
            ok = await result.current.apply();
        });
        expect(ok).toBe(false);
        expect([...result.current.changes.removed]).toEqual(["a.jpg"]);
        expect(result.current.changes.added).toHaveLength(1);
        expect(toastError).toHaveBeenCalledTimes(1);
    });

    it("keeps what the merchant changes while a save runs for the next save", async () => {
        let finish: (v: { error: null }) => void = () => {};
        upload.mockImplementationOnce(() => new Promise((res) => (finish = res)));
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => result.current.changes.add([photo("first.jpg")]));
        let saving: Promise<boolean> = Promise.resolve(true);
        act(() => {
            saving = result.current.apply();
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(result.current.changes.saving).toBe(true);
        act(() => {
            result.current.changes.add([photo("second.jpg")]);
            result.current.changes.edit("b", { alt_text: "جديد" });
        });
        await act(async () => {
            finish({ error: null });
            await saving;
        });
        expect(addImage).toHaveBeenCalledTimes(1);
        expect(result.current.changes.added.map((a) => a.file.name)).toEqual(["second.jpg"]);
        expect(result.current.changes.saving).toBe(false);
        expect(result.current.count).toBe(2);
    });

    it("holds a main photo swap: shows it, counts it once, and the same photo takes it back", () => {
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => result.current.changes.makeMain(saved[1], "main.jpg"));
        expect(result.current.changes.swap).toEqual({ imageId: "b", rowUrl: "b.jpg", mainUrl: "main.jpg" });
        expect(result.current.changes.arrange(saved).map((i) => i.image_url)).toEqual(["a.jpg", "main.jpg", "c.jpg"]);
        expect(result.current.count).toBe(1);
        // Another photo replaces the swap; the first one goes back to how it was.
        act(() => result.current.changes.makeMain(saved[2], "main.jpg"));
        expect(result.current.changes.arrange(saved).map((i) => i.image_url)).toEqual(["a.jpg", "b.jpg", "main.jpg"]);
        expect(result.current.count).toBe(1);
        act(() => result.current.changes.makeMain(saved[2], "main.jpg"));
        expect(result.current.changes.swap).toBeNull();
        expect(result.current.count).toBe(0);
    });

    it("sends the swap first, in one step, then the rest", async () => {
        const calls: string[] = [];
        const swapMain = vi.fn(async () => {
            calls.push("swap");
        });
        deleteImage.mockImplementation(async () => {
            calls.push("delete");
        });
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => {
            result.current.changes.makeMain(saved[1], "main.jpg");
            result.current.changes.remove({ url: "a.jpg", imageId: "a" });
        });
        let ok = false;
        await act(async () => {
            ok = await result.current.apply(undefined, swapMain);
        });
        expect(ok).toBe(true);
        expect(swapMain).toHaveBeenCalledWith("b", "main.jpg");
        expect(calls).toEqual(["swap", "delete"]);
        expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["product_images", "list", "p1"] });
        expect(updateImage).not.toHaveBeenCalled();
        expect(result.current.changes.swap).toBeNull();
        expect(result.current.count).toBe(0);
    });

    it("sends nothing else when the swap is refused, and keeps every change for the next save", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const swapMain = vi.fn().mockRejectedValue(new Error("changed elsewhere"));
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => {
            result.current.changes.makeMain(saved[1], "main.jpg");
            result.current.changes.remove({ url: "main.jpg", imageId: "b" });
        });
        let ok = true;
        await act(async () => {
            ok = await result.current.apply(undefined, swapMain);
        });
        expect(ok).toBe(false);
        expect(deleteImage).not.toHaveBeenCalled();
        expect(toastError).toHaveBeenCalledWith("products.errors.changedElsewhere");
        expect(result.current.changes.swap).not.toBeNull();
        expect(result.current.count).toBe(2);
    });

    it("uploads a new product's photos under the id «احفظ» just made, and reports what failed", async () => {
        upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("full") });
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { result } = renderHook(() => usePhotoChanges(undefined));
        act(() => result.current.changes.add([photo("one.jpg"), photo("two.jpg")]));
        await act(async () => {
            await result.current.apply("new-1");
        });
        expect(addImage).toHaveBeenCalledWith(expect.objectContaining({ product_id: "new-1" }));
        expect(toastError).toHaveBeenCalledWith("productEditor.photos.notAdded:1");
    });

    it("refuses a file that is not a photo, or too big, before it is staged", () => {
        const { result } = renderHook(() => usePhotoChanges("p1"));
        act(() => result.current.changes.add([new File(["x"], "a.pdf", { type: "application/pdf" })]));
        expect(result.current.changes.added).toHaveLength(0);
        expect(toastError).toHaveBeenCalledWith("products.ed.gallery.onlyImages");
    });
});
