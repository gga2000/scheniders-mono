import { describe, expect, it } from "vitest";
import { floorRoom, lineFloor } from "./floor-room";

const envoy = { price: 29750, variants: [{ id: "big", price: 45000 }, { id: "same", price: null }] };
const line = (over: object = {}) => ({ price: 29750, quantity: 1, product_id: "p", ...over });

describe("lineFloor", () => {
    it("is the merchant's price for the product itself", () => {
        expect(lineFloor(line(), 27500, envoy)).toBe(27500);
    });
    it("takes the same amount off a size that has its own price", () => {
        expect(lineFloor(line({ variant_id: "big" }), 27500, envoy)).toBe(42750);
        expect(lineFloor(line({ variant_id: "same" }), 27500, envoy)).toBe(27500);
    });
    it("stays at the price once the price itself went under it", () => {
        expect(lineFloor(line(), 31000, envoy)).toBe(29750);
    });
    it("keeps the gift wrap on top", () => {
        expect(lineFloor(line({ gift_wrap: true, gift_wrap_price: 2000 }), 27500, envoy)).toBe(29500);
    });
    it("says nothing without a floor or a known product", () => {
        expect(lineFloor(line(), undefined, envoy)).toBeNull();
        expect(lineFloor(line(), 27500, undefined)).toBeNull();
    });
});

describe("floorRoom", () => {
    it("is what may still come off, over every piece", () => {
        expect(floorRoom([line({ quantity: 2 })], [27500], 1000)).toBe(3500);
    });
    it("goes below zero past the lowest price", () => {
        expect(floorRoom([line()], [27500], 3000)).toBe(-750);
    });
    it("counts a line already priced under its floor", () => {
        expect(floorRoom([line({ price: 27000 })], [27500], 0)).toBe(-500);
    });
    it("cannot say an order is under when another product has no floor", () => {
        expect(floorRoom([line(), line({ price: 10000 })], [27500, null], 1000)).toBe(1250);
        expect(floorRoom([line(), line({ price: 10000 })], [27500, null], 3000)).toBeNull();
    });
    it("says nothing when no line has a floor", () => {
        expect(floorRoom([line()], [null], 3000)).toBeNull();
    });
});
