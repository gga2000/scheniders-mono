import { describe, expect, it } from "vitest";
import type { Product } from "@/types/product";
import { bestCarriers, dailyRate, pulseMap, sleepRows, stockPulseSchema, type Pulse } from "./stock-pulse";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

const product = (id: string, over: Partial<Product> = {}): Product =>
    ({ id, name: id, price: 20000, cost: 8000, stock_quantity: 10, product_type: "physical", created_at: ago(300), ...over }) as Product;
const pulse = (productId: string, over: Partial<Pulse> = {}): Pulse => ({
    productId, variantId: null, sold30: 0, sold90: 0, lastSoldAt: null, lastInAt: null, shelf30: 30, shelf90: 90, ...over,
});

describe("dailyRate", () => {
    it("counts only the days it was on the shelf", () => {
        expect(dailyRate(pulse("a", { sold30: 30, sold90: 60 }))).toBe(1);
        // Ran out after 15 days: it sells two a day, not one.
        expect(dailyRate(pulse("a", { sold30: 30, shelf30: 15 }))).toBe(2);
    });
    it("falls back to 90 days when the last month says too little", () => {
        expect(dailyRate(pulse("a", { sold30: 2, shelf30: 3, sold90: 40, shelf90: 40 }))).toBe(1);
        expect(dailyRate(pulse("a", { sold30: 0, sold90: 9 }))).toBe(0.1);
    });
    it("is not blown up by one day on the shelf, and is zero without sales", () => {
        expect(dailyRate(pulse("a", { sold30: 5, sold90: 5, shelf30: 1, shelf90: 1 }))).toBe(0.5);
        expect(dailyRate(pulse("a"))).toBe(0);
        expect(dailyRate(undefined)).toBe(0);
    });
});

describe("sleepRows", () => {
    const rows = (products: Product[], pulses: Pulse[]) => sleepRows(products, pulseMap(pulses), NOW).map((r) => [r.product.id, r.days, r.since, r.pieces, r.cost]);

    it("lists what sold nothing in 60 days, the most money first", () => {
        expect(
            rows(
                [product("few", { stock_quantity: 2 }), product("many"), product("awake")],
                [pulse("few", { lastSoldAt: ago(61) }), pulse("many"), pulse("awake", { lastSoldAt: ago(59) })],
            ),
        ).toEqual([
            ["many", 300, "arrival", 10, 80000],
            ["few", 61, "sale", 2, 16000],
        ]);
    });
    it("gives new pieces their time, and forgets empty shelves, supplies and archived ones", () => {
        expect(
            rows(
                [product("fresh"), product("born", { created_at: ago(20) }), product("empty", { stock_quantity: 0 }), product("bag", { is_supply: true }), product("old", { is_archived: true })],
                [pulse("fresh", { lastSoldAt: ago(100), lastInAt: ago(10) }), pulse("born"), pulse("empty"), pulse("bag"), pulse("old")],
            ),
        ).toEqual([]);
    });
    it("gives pieces typed in yesterday their time too, though the ledger calls them a count", () => {
        expect(rows([product("typed", { stock_quantity: 50 })], [pulse("typed", { shelf30: 1, shelf90: 1 })])).toEqual([]);
        expect(rows([product("typed", { stock_quantity: 50 })], [pulse("typed", { shelf90: 60 })])).toHaveLength(1);
    });
    it("counts sizes with their own cost, and says when the cost is unknown", () => {
        const sized = product("shirt", { stock_quantity: 0, variants: [{ id: "s", stock_quantity: 3, cost: 9000 }, { id: "m", stock_quantity: 2, cost: null }] as Product["variants"] });
        expect(rows([sized, product("nocost", { cost: undefined })], [pulse("shirt"), pulse("nocost")])).toEqual([
            ["shirt", 300, "arrival", 5, 43000],
            ["nocost", 300, "arrival", 10, null],
        ]);
    });
});

describe("bestCarriers", () => {
    it("picks the month's best sellers that are awake, visible and in stock", () => {
        const products = [product("top", { stock_quantity: 0 }), product("hidden", { is_visible: false }), product("good"), product("ok")];
        const pulses = pulseMap([pulse("top", { sold30: 90 }), pulse("hidden", { sold30: 80 }), pulse("good", { sold30: 50 }), pulse("ok", { sold30: 5 })]);
        const ids = (asleep: string[], count: number) => bestCarriers(products, pulses, new Set(asleep), count).map((p) => p.id);
        expect(ids([], 3)).toEqual(["good", "ok"]);
        expect(ids([], 1)).toEqual(["good"]);
        expect(ids(["good"], 3)).toEqual(["ok"]);
        expect(bestCarriers([product("quiet")], pulseMap([pulse("quiet")]), new Set(), 3)).toEqual([]);
    });
});

it("reads the database's rows", () => {
    expect(
        stockPulseSchema.parse([{ product_id: "p", variant_id: "v", sold_30d: "4", sold_90d: 9, last_sold_at: null, last_in_at: null, shelf_30d: "18.0", shelf_90d: "78.0" }]),
    ).toEqual([{ productId: "p", variantId: "v", sold30: 4, sold90: 9, lastSoldAt: null, lastInAt: null, shelf30: 18, shelf90: 78 }]);
});
