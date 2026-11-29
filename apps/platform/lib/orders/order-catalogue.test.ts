import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import {
    catalogueItems,
    catalogueLabel,
    catalogueOrderLines,
    linesNotInOrder,
    ORDER_CATALOGUE_MAX_CHARS,
    ORDER_CATALOGUE_MAX_LINES,
    orderCatalogue,
    type CatalogueProduct,
} from "./order-catalogue";

const product = (id: string, extra: Partial<Product> = {}) =>
    ({ id, name: `منتج ${id}`, price: 1000, is_archived: false, is_supply: false, ...extra }) as Product;

/** The test shop's shirt: three sizes, L dearer, one size off sale. */
const shirt: CatalogueProduct = {
    id: "shirt",
    name: "تيشيرت قطن أسود",
    price: 15000,
    variants: [
        { id: "l", name: "L", price: 17000, display_order: 2 },
        { id: "s", name: "S", price: null, display_order: 0 },
        { id: "m", name: "M", display_order: 1 },
        { id: "xl", name: "XL", price: 17000, display_order: 3, is_enabled: false },
    ],
};

describe("orderCatalogue", () => {
    it("lists what the picker sells, real stock before filler, capped at 400 lines", () => {
        const lines = orderCatalogue([
            product("filler", { is_filler: true }),
            product("old", { is_archived: true }),
            product("box", { is_supply: true }),
            ...Array.from({ length: 450 }, (_, index) => product(String(index))),
        ]);
        expect(lines).toHaveLength(ORDER_CATALOGUE_MAX_LINES);
        expect(lines.some((line) => ["old", "box", "filler"].includes(line.product.id))).toBe(false);
        expect(orderCatalogue([product("filler", { is_filler: true }), product("real")]).map((line) => line.product.id)).toEqual(["real", "filler"]);
    });

    it("gives each size still on sale its own line, in the merchant's order", () => {
        expect(orderCatalogue([shirt]).map((line) => [line.variant?.id, line.label])).toEqual([
            ["s", "تيشيرت قطن أسود - S"],
            ["m", "تيشيرت قطن أسود - M"],
            ["l", "تيشيرت قطن أسود - L"],
        ]);
    });

    it("names a product by its title and its short name, one line of text at most 120 characters", () => {
        const [cap] = orderCatalogue([product("cap", { name: "كاب", short_name: " كاب أسود " })]);
        expect(cap.label).toBe("كاب (كاب أسود)");
        const [long] = orderCatalogue([product("long", { name: `حقيبة\n\nجلد   ${"ا".repeat(200)}` })]);
        expect(long.label.startsWith("حقيبة جلد ا")).toBe(true);
        expect(long.label).toHaveLength(ORDER_CATALOGUE_MAX_CHARS);
        expect(catalogueLabel("  تيشيرت   أسود - M ")).toBe("تيشيرت أسود - M");
    });
});

describe("catalogueItems", () => {
    it("keeps only numbers on the list, each once with its quantities added up, 1 to 99 pieces", () => {
        const items = catalogueItems(
            [{ ref: 2, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3, quantity: 0 }, { ref: 9, quantity: 1 }, { ref: 1, quantity: 500 }, { ref: "1" }],
            3,
        );
        expect(items).toEqual([{ ref: 2, quantity: 3 }, { ref: 3, quantity: 1 }, { ref: 1, quantity: 99 }]);
    });

    it("counts one piece when no quantity, or no whole one, was given", () => {
        expect(catalogueItems([{ ref: 1 }, { ref: 2, quantity: -4 }, { ref: 3, quantity: 1.5 }, { ref: 4, quantity: "two" }], 4)).toEqual([
            { ref: 1, quantity: 1 },
            { ref: 2, quantity: 1 },
            { ref: 3, quantity: 1 },
            { ref: 4, quantity: 1 },
        ]);
    });

    it("drops numbers below 1, fractions and anything that is not an item", () => {
        expect(catalogueItems([{ ref: 0, quantity: 1 }, { ref: -1, quantity: 1 }, { ref: 1.5, quantity: 1 }, null, "1", 1], 3)).toEqual([]);
    });

    it("takes nothing when no list was sent", () => {
        expect(catalogueItems([{ ref: 1, quantity: 1 }], 0)).toEqual([]);
    });
});

describe("catalogueOrderLines", () => {
    it("turns line numbers into the lines the picker would add, with the size's own price", () => {
        const catalogue = orderCatalogue([shirt, product("bag", { name: "حقيبة ظهر جلد", price: 45000, image_url: "bag.jpg", tag_color: "#ef4444" })]);
        const lines = catalogueOrderLines(catalogue, [{ ref: 3, quantity: 2 }, { ref: 1, quantity: 1 }, { ref: 4, quantity: 1 }, { ref: 9, quantity: 1 }]);
        expect(lines).toEqual([
            { product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود", price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "shirt", variant_id: "s", variant_name: "S", name: "تيشيرت قطن أسود", price: 15000, quantity: 1, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "bag.jpg", tag_color: "#ef4444", is_open_box: false },
        ]);
    });
});

describe("linesNotInOrder", () => {
    it("skips lines the order already has, by product and size", () => {
        const catalogue = orderCatalogue([product("a"), product("b"), shirt]);
        const read = catalogueOrderLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3, quantity: 1 }, { ref: 4, quantity: 1 }]);
        const have = [
            { product_id: "b", name: "b", price: 1000, quantity: 1 },
            { product_id: "shirt", variant_id: "s", name: "تيشيرت", price: 15000, quantity: 1 },
        ];
        expect(linesNotInOrder(read, have).map((line) => [line.product_id, line.variant_id, line.quantity])).toEqual([
            ["a", undefined, 2],
            ["shirt", "m", 1],
        ]);
    });
});
