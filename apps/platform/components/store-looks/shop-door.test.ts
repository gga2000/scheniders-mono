import { describe, expect, it } from "vitest";
import { keyedDoor, liveDoor, previewDoor } from "./shop-door";

describe("the way into a shop in a frame", () => {
    it("opens any page of a preview shop", () => {
        const door = previewDoor("https://preview-t2-volt.usefermi.com");
        expect(door.to("/")).toBe("https://preview-t2-volt.usefermi.com/");
        expect(door.to("/products/volt-phone")).toBe("https://preview-t2-volt.usefermi.com/products/volt-phone");
        expect(door.pathOf("/products/volt-phone")).toBe("/products/volt-phone");
    });

    it("keeps the merchant's own visits to the open shop out of its numbers", () => {
        expect(liveDoor("https://noon.usefermi.com").to("/products/a")).toBe("https://noon.usefermi.com/products/a?sb_quiet=1");
    });

    it("lands a keyed link on the page asked for, key and all", () => {
        const door = keyedDoor("https://try-noon.usefermi.com/api/draft-view?tenant=try-noon&token=k%2Bk&to=%2F");
        expect(door.to("/checkout")).toBe("https://try-noon.usefermi.com/api/draft-view?tenant=try-noon&token=k%2Bk&to=%2Fcheckout");
        expect(door.to("/")).toContain("to=%2F");
        expect(door.pathOf("/")).toBe("/");
    });

    it("reads a page past the shop's own name, where shops share one address", () => {
        const preview = previewDoor("http://localhost:3001/s/preview-volt");
        expect(preview.to("/products/a")).toBe("http://localhost:3001/s/preview-volt/products/a");
        expect(preview.pathOf("/s/preview-volt")).toBe("/");
        expect(preview.pathOf("/s/preview-volt/checkout")).toBe("/checkout");

        const mine = keyedDoor("http://localhost:3001/api/draft-view?tenant=try-noon&token=k&to=%2Fs%2Ftry-noon%2F");
        expect(new URL(mine.to("/products/a")).searchParams.get("to")).toBe("/s/try-noon/products/a");
        expect(mine.pathOf("/s/try-noon/products/a")).toBe("/products/a");
    });
});
