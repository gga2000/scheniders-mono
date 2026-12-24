import { describe, expect, it } from "vitest";
import { buildPhotoIndex, linePhoto } from "./line-photo";

const index = buildPhotoIndex([
    { id: "p1", name: "Envoy", image_url: "envoy.webp" },
    { id: "p2", name: "Fusion", image_url: null },
    { id: "p3", name: "تيشيرت", image_url: "a.webp" },
    { id: "p4", name: "تيشيرت", image_url: "b.webp" },
    { id: "p5", name: "تيشيرت", image_url: "c.webp" },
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
    it("says nothing before the products are read", () => {
        expect(linePhoto({ product_id: "p1" }, undefined, none)).toBeNull();
    });
});
