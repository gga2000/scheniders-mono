import { describe, expect, it } from "vitest";
import { changedNames } from "./product-save-bar";

describe("changedNames", () => {
    it("names each change once, in plain words, and puts every rare field under more options", () => {
        expect(changedNames(["price", "storefront_stock", "storefront_sold_out", "barcode", "weight", "variants", "variant_options"])).toEqual([
            "price",
            "storeShows",
            "more",
            "sizes",
        ]);
    });
});
