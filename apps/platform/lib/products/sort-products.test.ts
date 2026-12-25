import { describe, expect, it } from "vitest";
import type { Product } from "@/types/product";
import { sortProducts } from "./sort-products";

const product = (id: string, price: number, cost: number | undefined, stock: number): Product =>
    ({ id, name: id, price, cost, stock_quantity: stock }) as Product;

const list = [
    product("a", 10_000, 8_000, 5), // 20%
    product("b", 10_000, undefined, 1),
    product("c", 20_000, 5_000, 9), // 75%
    product("d", 10_000, 12_000, 3), // loses 20%
];
const ids = (by: Parameters<typeof sortProducts>[1]["by"], reversed = false) =>
    sortProducts(list, { by, reversed, locale: "en" }).map((p) => p.id);

describe("sortProducts", () => {
    it("sorts by margin, best first, and turns around", () => {
        expect(ids("margin")).toEqual(["c", "a", "d", "b"]);
        expect(ids("margin", true)).toEqual(["d", "a", "c", "b"]);
    });

    it("keeps a product with no cost last either way: it has no margin to compare", () => {
        expect(ids("margin").at(-1)).toBe("b");
        expect(ids("margin", true).at(-1)).toBe("b");
    });

    it("turns any order around without touching the list it was given", () => {
        expect(ids("name")).toEqual(["a", "b", "c", "d"]);
        expect(ids("name", true)).toEqual(["d", "c", "b", "a"]);
        expect(ids("stock")).toEqual(["c", "a", "d", "b"]);
        expect(ids("lowStock")).toEqual(["b", "d", "a", "c"]);
        expect(list.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    });
});
