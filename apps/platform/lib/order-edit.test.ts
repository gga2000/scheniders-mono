import { describe, expect, it } from "vitest";
import { editChanges, offerAddOn, parseItemsText, parseOrderEdit } from "@/lib/order-edit";

// Shapes copied from live order_events rows (shop #100012, 4-7 Dec 2026).
describe("parseOrderEdit", () => {
    it("reads the history row the feed returns", () => {
        expect(parseOrderEdit({ by: "karrar", fields: [{ f: "phone", old: "07818486272", new: "07723427428" }] }))
            .toEqual({ by: "karrar", fields: [{ f: "phone", old: "07818486272", new: "07723427428" }] });
    });
    it("says nothing for a missing or empty edit", () => {
        expect(parseOrderEdit(null)).toBeNull();
        expect(parseOrderEdit({ by: "x", fields: [] })).toBeNull();
        expect(parseOrderEdit({ fields: "nope" })).toBeNull();
    });
});

describe("parseItemsText", () => {
    it("reads names and quantities", () => {
        expect([...parseItemsText("فيوجن ×2، انفوي")]).toEqual([["فيوجن", 2], ["انفوي", 1]]);
        expect(parseItemsText(null).size).toBe(0);
    });
});

describe("editChanges", () => {
    it("names the product added and the price before and after", () => {
        const edit = parseOrderEdit({
            by: "karrar",
            fields: [
                { f: "price", old: 36750, new: 60000 },
                { f: "items", old: "فيوجن", new: "فيوجن، انفوي" },
                { f: "discount", old: 0, new: 750 },
            ],
        });
        expect(edit && editChanges(edit)).toEqual([
            { kind: "added", item: "انفوي", qty: 1 },
            { kind: "field", field: "price", from: "36750", to: "60000" },
            { kind: "field", field: "discount", from: "0", to: "750" },
        ]);
    });
    it("names a product taken out and a quantity changed", () => {
        const edit = parseOrderEdit({
            by: "Mohammed",
            fields: [{ f: "items", old: "بيرسيفيرون، فيوجن، ويفر", new: "بيرسيفيرون ×2، فيوجن" }],
        });
        expect(edit && editChanges(edit)).toEqual([
            { kind: "qty", item: "بيرسيفيرون", from: 1, to: 2 },
            { kind: "removed", item: "ويفر", qty: 1 },
        ]);
    });
    it("keeps words as words, empty as nothing", () => {
        const edit = parseOrderEdit({
            by: "karrar",
            fields: [{ f: "address", old: null, new: "الفاو - قرب المركز" }, { f: "notes", old: "[سلة متروكة]", new: "" }],
        });
        expect(edit && editChanges(edit)).toEqual([
            { kind: "field", field: "address", from: null, to: "الفاو - قرب المركز" },
            { kind: "field", field: "notes", from: "[سلة متروكة]", to: null },
        ]);
    });
});

describe("offerAddOn", () => {
    it("is the shopper adding a product through the store", () => {
        const edit = parseOrderEdit({
            by: "Storefront",
            fields: [{ f: "items", old: "فيوجن ×2", new: "فيوجن ×2، انفوي" }, { f: "price", old: 73500, new: 92500 }],
        });
        expect(edit && offerAddOn(edit)).toEqual({ items: ["انفوي"], added: 19000 });
    });
    it("is not a teammate's edit, nor a store change that took something out", () => {
        const byTeam = parseOrderEdit({ by: "karrar", fields: [{ f: "items", old: "فيوجن", new: "فيوجن، انفوي" }] });
        const removal = parseOrderEdit({ by: "Storefront", fields: [{ f: "items", old: "فيوجن، انفوي", new: "فيوجن" }] });
        expect(byTeam && offerAddOn(byTeam)).toBeNull();
        expect(removal && offerAddOn(removal)).toBeNull();
    });
});
