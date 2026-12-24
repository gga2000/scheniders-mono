import { describe, it, expect } from "vitest";
import type { Order } from "@/types/order";
import { changedFields, clashingFields, sameValue, takeFields, withoutFields } from "./edit-merge";

const row = {
    id: "o1", version: 3, customer_name: "علي", phone: "07700000000", notes: null, price: 1000, discount_amount: 0,
    city: "بغداد", governorate_code: "BGD", prime_district: null, address_details: "x",
    items: [{ name: "a", price: 1000, quantity: 1 }],
} as unknown as Order;
const seed: Partial<Order> = { ...row, phone: "0770 000 0000", notes: "" };

describe("changedFields", () => {
    it("is empty for an untouched form, whatever way the form writes a phone or an empty note", () => {
        expect(changedFields(row, seed, { ...seed })).toEqual({});
    });
    it("holds only the edited field", () => {
        expect(changedFields(row, seed, { ...seed, notes: "call first" })).toEqual({ notes: "call first" });
    });
    it("sends products, price and discount together", () => {
        expect(Object.keys(changedFields(row, seed, { ...seed, price: 900, discount_amount: 100 })).sort())
            .toEqual(["discount_amount", "items", "price"]);
    });
    it("keeps a field cleared to nothing", () => {
        expect(changedFields(row, seed, { ...seed, address_details: "" })).toEqual({ address_details: "" });
    });
});

describe("clashingFields", () => {
    it("ignores newer changes to other fields", () => {
        expect(clashingFields(row, { ...row, version: 4, price: 2000 }, { notes: "n" })).toEqual([]);
    });
    it("names the money group when a line edit meets a price change", () => {
        expect(clashingFields(row, { ...row, price: 2000 }, { items: [], price: 0, discount_amount: 0 })).toEqual(["price"]);
    });
    it("does not clash when both sides wrote the same thing", () => {
        expect(clashingFields(row, { ...row, notes: "n" }, { notes: "n" })).toEqual([]);
    });
});

it("drops or takes a whole group", () => {
    const updates = { items: [], price: 0, discount_amount: 0, notes: "n" };
    expect(withoutFields(updates, ["price"])).toEqual({ notes: "n" });
    expect(takeFields({ ...updates }, { ...row, price: 2000 }, ["price"])).toMatchObject({ price: 2000, items: row.items, notes: "n" });
});

it("does not read jsonb key order as a change", () => {
    expect(sameValue([{ a: 1, b: 2 }], [{ b: 2, a: 1 }])).toBe(true);
});
