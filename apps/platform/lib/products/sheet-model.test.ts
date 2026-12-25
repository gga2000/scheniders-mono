import { describe, expect, it } from "vitest";
import type { Product, ProductVariant } from "@/types/product";
import { canType, changeCount, missingPrices, pasteCells, rebase, rowNow, sheetRows, typeCell, undoRows, type SheetEdits } from "./sheet-model";

const product = (id: string, over: Partial<Product> = {}): Product =>
    ({ id, name: id, price: 30000, cost: 9000, stock_quantity: 10, reserved_quantity: 0, is_visible: true, ...over }) as Product;
const sizes = (...prices: number[]) => prices.map((price, i) => ({ id: `s${i}`, price, cost: 9000 }) as ProductVariant);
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
    it("leaves weights, and sizes with numbers of their own, to the product's page", () => {
        const shirt = product("a", { stock_by_size: true, variants: sizes(30000, 30000) });
        expect(canType(shirt, "stock", ALL)).toBe(false);
        expect(canType(shirt, "price", ALL)).toBe(true);
        const mixed = product("a", { stock_by_size: true, variants: sizes(30000, 34000) });
        expect(canType(mixed, "price", ALL)).toBe(false);
        expect(canType(mixed, "cost", ALL)).toBe(true);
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

    it("undoes to zero what stood below it, and leaves a price that was missing", () => {
        const draft = product("a", { price: 0, stock_quantity: -3 });
        const typed = typeCell(typeCell(NONE, draft, "price", 25000), draft, "stock", 8);
        expect(undoRows(sheetRows(typed))).toEqual([{ id: "a", was: { stock: 8 }, now: { stock: 0 } }]);
        expect(undoRows(sheetRows(typeCell(NONE, draft, "price", 25000)))).toEqual([]);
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

    it("drops a price when a size got its own meanwhile", () => {
        expect(rebase(edits, [product("a", { variants: sizes(30000, 34000) })])).toEqual({ a: { is_visible: { was: true, now: false } } });
    });
});

describe("pasteCells", () => {
    const rows = [product("a"), product("b", { stock_by_size: true }), product("c")];
    const paste = (text: string, field: "price" | "cost" | "stock" = "price") => pasteCells(NONE, rows, { row: 0, field }, text, ALL);

    it("leaves one plain number to the box itself", () => {
        expect(paste("28,000")).toBeNull();
    });

    it("pastes a column down, Arabic digits too, and counts what is not a number", () => {
        const got = paste("28,000\r\nمنتج\r\n٢٧٠٠٠\r\n26000\r\n");
        expect(got?.edits.a.price?.now).toBe(28000);
        expect(got?.edits.b).toBeUndefined();
        expect(got?.edits.c.price?.now).toBe(27000);
        expect(got?.left).toBe(1);
    });

    it("pastes across the number columns and counts the cells kept on the product's page", () => {
        const got = paste("8000\t5\t999\n0\t7", "cost");
        expect(got?.edits.a).toEqual({ cost: { was: 9000, now: 8000 }, stock: { was: 10, now: 5 } });
        expect(got?.edits.b).toEqual({ cost: { was: 9000, now: null } });
        expect(got?.left).toBe(1);
    });

    it.each(["25,000.00", "25,000 IQD", "٢٥٬٠٠٠ د.ع.", "د.ع.\u200f 25,000.000", "25000.0"])("reads %s as 25 thousand, alone or in a column", (text) => {
        expect(paste(text)?.edits.a.price?.now).toBe(25000);
        expect(paste(`${text}\n${text}`)?.edits.b.price?.now).toBe(25000);
    });

    it.each(["25.000", "24.50", "$25", "-5"])("does not guess at %s", (text) => {
        expect(paste(text)).toEqual({ edits: {}, left: 1 });
    });

    it("passes over empty cells without a word", () => {
        expect(paste("\n\n26000")).toMatchObject({ left: 0, edits: { c: { price: { now: 26000 } } } });
    });
});
