import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteImage = vi.fn();
const removeImported = vi.fn();
const toastError = vi.fn();
vi.mock("@/hooks/use-product-images-query", () => ({
    useDeleteProductImageMutation: () => ({ mutateAsync: deleteImage }),
    useRemoveProductGalleryUrlMutation: () => ({ mutateAsync: removeImported }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (m: string) => toastError(m) } }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));

import { usePhotoRemovals } from "./use-photo-removals";

describe("usePhotoRemovals", () => {
    beforeEach(() => {
        deleteImage.mockReset().mockResolvedValue(undefined);
        removeImported.mockReset().mockResolvedValue(undefined);
        toastError.mockReset();
    });

    it("waits for apply, and a photo put back is never deleted", async () => {
        const { result } = renderHook(() => usePhotoRemovals("p1"));
        act(() => {
            result.current.remove({ url: "a.jpg", imageId: "img-a" });
            result.current.remove({ url: "b.jpg" });
            result.current.remove({ url: "c.jpg", imageId: "img-c" });
            result.current.restore("c.jpg");
        });
        expect(result.current.count).toBe(2);
        expect(result.current.removed.has("c.jpg")).toBe(false);
        expect(deleteImage).not.toHaveBeenCalled();

        let ok = false;
        await act(async () => {
            ok = await result.current.apply();
        });
        expect(ok).toBe(true);
        expect(deleteImage).toHaveBeenCalledWith({ id: "img-a", imageUrl: "a.jpg" });
        expect(removeImported).toHaveBeenCalledWith({ productId: "p1", url: "b.jpg" });
        expect(deleteImage).toHaveBeenCalledTimes(1);
        expect(result.current.count).toBe(0);
    });

    it("keeps a failed removal marked for the next save, and says so once", async () => {
        deleteImage.mockRejectedValueOnce(new Error("storage down"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { result } = renderHook(() => usePhotoRemovals("p1"));
        act(() => {
            result.current.remove({ url: "a.jpg", imageId: "img-a" });
            result.current.remove({ url: "b.jpg" });
        });
        let ok = true;
        await act(async () => {
            ok = await result.current.apply();
        });
        expect(ok).toBe(false);
        expect([...result.current.removed]).toEqual(["a.jpg"]);
        expect(toastError).toHaveBeenCalledTimes(1);
    });
});
