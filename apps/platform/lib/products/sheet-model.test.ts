import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import { canType, changeCount, missingPrices, pasteCells, rebase, rowNow, sheetRows, typeCell, undoRows, type SheetEdits } from "./sheet-model";

const product = (id: string, over: Partial<Product> = {}): Product =>
    ({ id, name: id, price: 30000, cost: 9000, stock_quantity: 10, reserved_quantity: 0, is_visible: true, ...over }) as Product;
const ALL = { manage: true, edit: true };
const NONE: SheetEdits = {};

describe("typeCell", () => {
    it("keeps the value it replaces, and drops the change when that value is typed back", () => {
        const a = product("a");
        const once = typeCell(NONE, a, "price", 28000);
        const twice = typeCell(once, a, "price", 27000);
        expect(twice.a.price).toEqual({ was: 30000, now: 27000 });
        expect(typeCell(twice, a, "price", 30000)).toEqual({});
    });

    it("keeps the first value when the list behind it changes meanwhile", () => {
        const typed = typeCell(NONE, product("a"), "price", 28000);
        const after = typeCell(typed, product("a", { price: 31000 }), "price", 29000);
        expect(after.a.price).toEqual({ was: 30000, now: 29000 });
    });

    it("reads an empty cost and a zero cost as the same", () => {
        expect(typeCell(NONE, product("a", { cost: 0 }), "cost", null)).toEqual({});
        expect(typeCell(NONE, product("a", { cost: 0 }), "cost", 500).a.cost).toEqual({ was: null, now: 500 });
    });

    it("takes no stock above what the database takes", () => {
        expect(typeCell(NONE, product("a"), "stock", 1_000_001)).toEqual({});
    });
});

describe("rowNow", () => {
    it("shows a cost that was emptied as empty, not as the saved one", () => {
        const a = product("a");
        expect(rowNow(a, typeCell(NONE, a, "cost", null).a).cost).toBeNull();
    });
});

describe("canType", () => {
    it("leaves sizes and weights to the product's page", () => {
        expect(canType(product("a", { stock_by_size: true }), "stock", ALL)).toBe(false);
        expect(canType(product("a", { stock_by_size: true }), "price", ALL)).toBe(true);
        expect(canType(product("a", { sell_unit: "kg" }), "price", ALL)).toBe(false);
        expect(canType(product("a", { sell_unit: "kg" }), "is_visible", ALL)).toBe(true);
    });

    it("leaves price and cost to whoever may set them", () => {
        const staff = { manage: false, edit: true };
        expect(canType(product("a"), "price", staff)).toBe(false);
        expect(canType(product("a"), "cost", staff)).toBe(false);
        expect(canType(product("a"), "stock", staff)).toBe(true);
    });
});

describe("the save", () => {
    const a = product("a");
    const b = product("b");
    const edits = typeCell(typeCell(typeCell(NONE, a, "price", 28000), a, "is_visible", false), b, "stock", 0);

    it("sends each cell with what it had, and undo is the same turned around", () => {
        expect(changeCount(edits)).toBe(3);
        const rows = sheetRows(edits);
        expect(rows).toEqual([
            { id: "a", was: { price: 30000, is_visible: true }, now: { price: 28000, is_visible: false } },
            { id: "b", was: { stock: 10 }, now: { stock: 0 } },
        ]);
        expect(undoRows(rows)[1]).toEqual({ id: "b", was: { stock: 0 }, now: { stock: 10 } });
    });

    it("waits for a price that was emptied", () => {
        expect(missingPrices(edits)).toEqual([]);
        expect(missingPrices(typeCell(edits, b, "price", 0))).toEqual(["b"]);
    });

    it("puts what was typed over what someone else saved", () => {
        const next = rebase(edits, [product("a", { price: 31000, is_visible: false })]);
        // b is gone, and a is already hidden.
        expect(next).toEqual({ a: { price: { was: 31000, now: 28000 } } });
    });
});

describe("pasteCells", () => {
    const rows = [product("a"), product("b", { stock_by_size: true }), product("c")];

    it("leaves a single value to the box itself", () => {
        expect(pasteCells(NONE, rows, { row: 0, field: "price" }, "28,000", ALL)).toBeNull();
    });

    it("pastes a column down, Arabic digits too, and skips what is not a number", () => {
        const next = pasteCells(NONE, rows, { row: 0, field: "price" }, "28,000\r\nمنتج\r\n٢٧٠٠٠\r\n26000\r\n", ALL);
        expect(next?.a.price?.now).toBe(28000);
        expect(next?.b).toBeUndefined();
        expect(next?.c.price?.now).toBe(27000);
    });

    it("pastes across the number columns and leaves locked cells alone", () => {
        const next = pasteCells(NONE, rows, { row: 0, field: "cost" }, "8000\t5\t999\n0\t7", ALL);
        expect(next?.a).toEqual({ cost: { was: 9000, now: 8000 }, stock: { was: 10, now: 5 } });
        expect(next?.b).toEqual({ cost: { was: 9000, now: null } });
    });
});
