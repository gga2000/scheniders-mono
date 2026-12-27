import { describe, expect, it } from "vitest";
import { formatIQD } from "@/lib/utils";
import type { Product } from "@/types/product";
import { phoneShelf, shelfRow, stockFixedHere } from "./phone-shelf";

const product = (id: string, over: Partial<Product> = {}) =>
    ({ id, name: id, sku: null, price: 25_000, stock_quantity: 50, reserved_quantity: 0, low_stock_threshold: 5, is_archived: false, is_supply: false, is_filler: false, ...over }) as unknown as Product;

const SHELF = [
    product("perfume"),
    product("low", { stock_quantity: 4 }),
    product("out", { stock_quantity: 2, reserved_quantity: 2, sku: "KM-7" }),
    product("extra", { is_filler: true, stock_quantity: 0 }),
    product("bags", { is_supply: true }),
    product("old", { is_archived: true }),
];
const ids = (products: Product[]) => products.map(({ id }) => id);
const OPEN = { query: "", filter: "all" } as const;

describe("the phone's shelf", () => {
    it("leaves supplies and archived products off, and puts extra products in a group of their own", () => {
        const { counts, shown, extra } = phoneShelf(SHELF, OPEN);
        expect(ids(shown)).toEqual(["perfume", "low", "out"]);
        expect(ids(extra)).toEqual(["extra"]);
        expect(counts).toEqual({ all: 3, low_stock: 1, out_of_stock: 1 });
    });

    it("filters by what is left to sell, not by what stands on the shelf", () => {
        const { shown, extra } = phoneShelf(SHELF, { ...OPEN, filter: "out_of_stock" });
        expect(ids(shown)).toEqual(["out"]);
        expect(ids(extra)).toEqual(["extra"]);
    });

    it("searches names and codes, extra products too", () => {
        expect(ids(phoneShelf(SHELF, { ...OPEN, query: " km-7 " }).shown)).toEqual(["out"]);
        const found = phoneShelf(SHELF, { ...OPEN, query: "EXTRA" });
        expect(ids(found.shown)).toEqual(["extra"]);
        expect(found.extra).toEqual([]);
    });
});

describe("a row", () => {
    const t = (key: string) => key;

    it("says the price and what is left, with a true minus for an oversell", () => {
        expect(shelfRow(product("a", { stock_quantity: 4 }), t, "ar")).toMatchObject({ price: formatIQD(25_000), stock: "4", stockLabel: "phone.products.low" });
        expect(shelfRow(product("a", { stock_quantity: 1, reserved_quantity: 3 }), t, "ar")).toMatchObject({ stock: "−2", stockLabel: "phone.products.out" });
    });

    it("counts and prices a product sold by weight in its own unit", () => {
        const dates = product("dates", { sell_unit: "kg", unit_step: 0.25, price: 1_000, stock_quantity: 40 });
        const row = shelfRow(dates, t, "ar");
        expect(row.stock).toContain("10");
        expect(row.price).toBe(`${formatIQD(4_000)} / sellUnit.kg`);
    });

    it("has a count to fix only where the product holds one", () => {
        expect(stockFixedHere(product("a"))).toBe(true);
        expect(stockFixedHere(product("a", { sell_unit: "kg" }))).toBe(false);
        expect(stockFixedHere(product("a", { stock_by_size: true }))).toBe(false);
    });
});
