import { describe, expect, it } from "vitest";
import { helperAskSchema, helperEventSchema, isBigPriceMove, type HelperChange } from "./protocol";

describe("the answer stream", () => {
    it("takes work only a newer server knows for plain thinking, not for a broken answer", () => {
        expect(helperEventSchema.parse({ type: "doing", what: "stock" })).toEqual({ type: "doing", what: "stock" });
        expect(helperEventSchema.parse({ type: "doing", what: "dreams" })).toEqual({ type: "doing", what: null });
    });

    it("sends no such lines to a panel that did not ask for them", () => {
        expect(helperAskSchema.parse({ question: "؟" }).doing).toBe(false);
    });
});

describe("a price that moves far", () => {
    const price = (from: number | null, to: number): HelperChange => ({ kind: "price", productId: "p", variantId: null, name: "Envoy", from, to, website: null, ownSizes: 0, followedProduct: false });
    it.each([
        ["under half", price(30_000, 14_999), true],
        ["exactly half", price(30_000, 15_000), false],
        ["exactly double", price(30_000, 60_000), false],
        ["over double", price(30_000, 60_001), true],
        ["no price before", price(null, 5_000), false],
        ["free before", price(0, 5_000), false],
        ["stock is not a price", { kind: "stock", productId: "p", variantId: null, name: "Envoy", from: 1, to: 90, held: 0, reason: "received" }, false],
    ] as [string, HelperChange, boolean][])("%s", (_, change, big) => {
        expect(isBigPriceMove(change)).toBe(big);
    });
});
