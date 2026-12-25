import { describe, expect, it } from "vitest";
import { buildPreviewUrl, canvasPageKey, type CanvasSubject } from "./editor-shell-utils";

const url = (page: string, subject?: CanvasSubject) => new URL(buildPreviewUrl("https://store.example/s/shop", "shop", page, "mobile", "ar", "tok", subject));

describe("what the canvas shows on a page every product or category shares", () => {
    it("names the chosen product on the product page only", () => {
        expect(url("product", { product: "p1" }).searchParams.get("product_slug")).toBe("p1");
        expect(url("home", { product: "p1" }).searchParams.has("product_slug")).toBe(false);
        // Left out, the preview shows the store's first product.
        expect(url("product").searchParams.has("product_slug")).toBe(false);
    });

    it("names the chosen category, or the whole store with an empty one", () => {
        expect(url("category", { category: "phones" }).searchParams.get("category_slug")).toBe("phones");
        expect(url("category", { category: "" }).searchParams.get("category_slug")).toBe("");
        expect(url("category").searchParams.has("category_slug")).toBe(false);
    });

    it("loads the canvas again only for a change it would draw", () => {
        expect(canvasPageKey("product", { product: "p1" })).not.toBe(canvasPageKey("product", { product: "p2" }));
        expect(canvasPageKey("category", { category: "" })).not.toBe(canvasPageKey("category", {}));
        expect(canvasPageKey("home", { product: "p1" })).toBe(canvasPageKey("home", { product: "p2" }));
    });
});
