import { describe, expect, it } from "vitest";
import { DEFAULT_SHOP_FILM, shopFilmFor } from "./intro-films";

describe("shopFilmFor", () => {
    it("shows the perfume shop when the shop has not said what it sells", () => {
        expect(shopFilmFor([])).toBe(DEFAULT_SHOP_FILM);
    });

    it("shows the merchant's own kind of shop", () => {
        expect(shopFilmFor(["clothing"])).toBe("shop-clothing");
        expect(shopFilmFor(["beauty"])).toBe("shop-beauty");
        expect(shopFilmFor(["electronics"])).toBe("shop-electronics");
        expect(shopFilmFor(["perfume"])).toBe(DEFAULT_SHOP_FILM);
    });

    it("follows the first ticked kind that has its own clip", () => {
        expect(shopFilmFor(["books", "electronics", "clothing"])).toBe("shop-electronics");
        expect(shopFilmFor(["perfume", "beauty"])).toBe(DEFAULT_SHOP_FILM);
    });

    it("keeps the perfume shop for kinds without a clip", () => {
        expect(shopFilmFor(["food", "car", "other"])).toBe(DEFAULT_SHOP_FILM);
    });
});
