import { describe, expect, it } from "vitest";
import { buildPhotoIndex, linePhoto, photoIndexOf } from "./line-photo";

const index = buildPhotoIndex([
    { id: "p1", name: "Envoy", image_url: "envoy.webp" },
    { id: "p2", name: "Fusion", image_url: null },
    { id: "p3", name: "تيشيرت", image_url: "a.webp" },
    { id: "p4", name: "تيشيرت", image_url: "b.webp" },
    { id: "p5", name: "تيشيرت", image_url: "c.webp" },
    { id: "p6", name: "Women's Summer Dress", short_name: "فستان", image_url: "dress.webp", variants: [{ id: "v-red", image_url: "red.webp" }, { id: "v-blue", image_url: null }] },
    { id: "p7", name: "Cap", image_url: null, variants: [{ id: "v-cap", image_url: "cap.webp" }] },
    { id: "p8", name: "Envoy mini", short_name: "تيشيرت", image_url: "mini.webp" },
]);
const none = new Set<string>();

describe("linePhoto", () => {
    it("keeps the photo saved with the order", () => {
        expect(linePhoto({ product_id: "p1", image_url: "old.webp" }, index, none)).toBe("old.webp");
    });
    it("takes the product's photo when the order has none, or its link is dead", () => {
        expect(linePhoto({ product_id: "p1" }, index, none)).toBe("envoy.webp");
        expect(linePhoto({ product_id: "p1", image_url: "old.webp" }, index, new Set(["old.webp"]))).toBe("envoy.webp");
        expect(linePhoto({ product_id: "p1", image_url: "old.webp" }, index, new Set(["old.webp", "envoy.webp"]))).toBeNull();
    });
    it("goes by the exact name only for a line with no product", () => {
        expect(linePhoto({ name: " envoy " }, index, none)).toBe("envoy.webp");
        expect(linePhoto({ product_id: "p2", name: "Envoy" }, index, none)).toBeNull();
    });
    it("never guesses between products that share a name", () => {
        expect(linePhoto({ name: "تيشيرت" }, index, none)).toBeNull();
        expect(linePhoto({ product_id: "p4", name: "تيشيرت" }, index, none)).toBe("b.webp");
    });
    it("shows the colour that was sold, and the product when that colour has no photo", () => {
        expect(linePhoto({ product_id: "p6", variant_id: "v-red" }, index, none)).toBe("red.webp");
        expect(linePhoto({ product_id: "p6", variant_id: "v-blue" }, index, none)).toBe("dress.webp");
        expect(linePhoto({ product_id: "p6", variant_id: "v-red" }, index, new Set(["red.webp"]))).toBe("dress.webp");
        expect(linePhoto({ product_id: "p7", variant_id: "v-cap" }, index, none)).toBe("cap.webp");
        expect(linePhoto({ product_id: "p7" }, index, none)).toBeNull();
    });
    it("knows a product by the short name its orders carry", () => {
        expect(linePhoto({ name: "فستان" }, index, none)).toBe("dress.webp");
        expect(linePhoto({ name: "women's  summer dress" }, index, none)).toBe("dress.webp");
    });
    it("builds one index per list, however many cards ask", () => {
        const products = [{ id: "p1", name: "Envoy", image_url: "envoy.webp" }];
        expect(photoIndexOf(products)).toBe(photoIndexOf(products));
        expect(photoIndexOf([...products])).not.toBe(photoIndexOf(products));
    });
    it("says nothing before the products are read", () => {
        expect(linePhoto({ product_id: "p1" }, undefined, none)).toBeNull();
    });
});
