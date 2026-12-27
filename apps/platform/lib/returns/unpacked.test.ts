import { describe, expect, it } from "vitest";
import { countPlaces, drawnPieces, unpackedPieces, type UnpackedParcel } from "./unpacked";

const parcel: UnpackedParcel = {
    orderId: "o1",
    orderNumber: "4261224090",
    items: [
        { product_id: "a", image_url: "a.webp" },
        { product_id: "b", variant_id: "b-50", image_url: "b.webp" },
    ],
    destinations: [
        { product_id: "b", variant_id: "b-50", quantity: 1, dest: "write_off" },
        { product_id: "a", quantity: 2, dest: "restock" },
        { product_id: "a", quantity: 1, dest: "write_off", missing: true },
    ],
};

describe("the pieces of a returned parcel", () => {
    it("are the ones that came back, sorted by place, each with its photo", () => {
        expect(unpackedPieces([parcel])).toEqual([
            { dest: "restock", image: "a.webp" },
            { dest: "restock", image: "a.webp" },
            { dest: "write_off", image: "b.webp" },
        ]);
    });

    it("a big lot is drawn with a few, and every place that got one is in the picture", () => {
        const lot = unpackedPieces([{ ...parcel, destinations: [
            { product_id: "a", quantity: 40, dest: "restock" },
            { product_id: "b", variant_id: "b-50", quantity: 1, dest: "write_off" },
        ] }]);
        expect(countPlaces(lot)).toEqual({ restock: 40, open_box: 0, write_off: 1 });
        expect(countPlaces(drawnPieces(lot, 6))).toEqual({ restock: 5, open_box: 0, write_off: 1 });
    });
});
