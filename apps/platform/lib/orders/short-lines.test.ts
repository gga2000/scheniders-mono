import { describe, expect, it } from "vitest";
import type { StockLane, StockTodayItem } from "./stock-today";
import { shortLines, stockLineKey, swapOptions } from "./short-lines";

const lane = (left: number): StockLane => ({ onHand: Math.max(left, 0), reserved: 0, left, today: 0, waiting: 0 });
const row = (productId: string, variantId: string | null, left: number, openLeft?: number): StockTodayItem => ({
    key: variantId ?? productId, productId, variantId, editable: true, name: productId, shortName: productId,
    variantName: variantId, sku: null, imageUrl: null, lowAt: 0, fresh: lane(left), openBox: openLeft === undefined ? null : lane(openLeft), state: "ok",
});
const stock = [row("shirt", "M", 5), row("shirt", "L", 0), row("shirt", "XL", 3), row("bag", null, 2, 0)];
const line = (product_id: string, variant_id: string | null, quantity = 1, is_open_box = false) => ({ product_id, variant_id, quantity, is_open_box });

describe("shortLines", () => {
    it("marks only the line its pile cannot cover", () => {
        const short = shortLines("new", [line("shirt", "M", 2), line("shirt", "L"), line("bag", null)], stock);
        expect([...short.keys()]).toEqual([stockLineKey(line("shirt", "L"))]);
        expect(short.get(stockLineKey(line("shirt", "L")))).toEqual({ left: 0 });
    });

    it("counts the whole quantity against what is free", () => {
        expect(shortLines("contacted", [line("shirt", "XL", 4), line("bag", null)], stock).size).toBe(1);
        expect(shortLines("contacted", [line("shirt", "XL", 3), line("bag", null)], stock).size).toBe(0);
    });

    it("reads the open-box pile for an open-box line", () => {
        expect(shortLines("new", [line("bag", null, 1, true), line("shirt", "M")], stock).size).toBe(1);
    });

    it("on a confirmed order, only an oversold pile is short", () => {
        const oversold = [row("shirt", "M", -1), row("bag", null, 0)];
        const short = shortLines("confirmed", [line("shirt", "M"), line("bag", null)], oversold);
        expect([...short.keys()]).toEqual([stockLineKey(line("shirt", "M"))]);
    });

    it("says nothing for one-line orders, closed orders or unknown products", () => {
        expect(shortLines("new", [line("shirt", "L")], stock).size).toBe(0);
        expect(shortLines("in_transit", [line("shirt", "L"), line("bag", null)], stock).size).toBe(0);
        expect(shortLines("new", [line("ghost", null), line("bag", null)], stock).size).toBe(0);
    });
});

describe("swapOptions", () => {
    it("offers the other sizes that can cover the line", () => {
        expect(swapOptions(line("shirt", "L", 2), stock).map((s) => s.variantId)).toEqual(["M", "XL"]);
        expect(swapOptions(line("shirt", "L", 4), stock).map((s) => s.variantId)).toEqual(["M"]);
        expect(swapOptions(line("bag", null), stock)).toEqual([]);
    });
});
