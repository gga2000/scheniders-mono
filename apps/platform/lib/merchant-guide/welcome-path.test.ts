import { describe, expect, it } from "vitest";
import { firstName, ownerNameGuess, welcomePath } from "./welcome-path";

describe("welcomePath", () => {
    it("shows the basics and first order before any answer", () => {
        const path = welcomePath({ inShop: null, staff: null });
        expect(path.rows.map((r) => r.id)).toEqual(["basics", "first_order"]);
        expect(path.more).toBe(5);
    });

    it("lists the three basics steps under the basics, in the order the guide walks them", () => {
        const [basics] = welcomePath({ inShop: null, staff: null }).rows;
        expect(basics.labelKey).toBe("guide.phase.foundation");
        expect(basics.steps.map((s) => s.id)).toEqual(["shop", "product", "open"]);
        expect(basics.steps.map((s) => s.labelKey)).toEqual(["guide.step.shop", "guide.step.product", "guide.step.open"]);
    });

    it("adds the till for a shop and the team for staff", () => {
        const path = welcomePath({ inShop: true, staff: true });
        expect(path.rows.map((r) => r.id)).toEqual(["basics", "first_order", "team", "till"]);
        expect(path.rows.filter((r) => r.added).map((r) => r.id)).toEqual(["team", "till"]);
    });

    it("adds nothing for an online-only solo shop", () => {
        expect(welcomePath({ inShop: false, staff: false }).rows).toHaveLength(2);
    });
});

describe("the one total of all the steps (Ali, 29 Nov)", () => {
    it("adds up every phase shown, and grows with the answers", () => {
        expect(welcomePath({ inShop: null, staff: null }).minutes).toBe(9);
        expect(welcomePath({ inShop: true, staff: false }).minutes).toBe(11);
        const path = welcomePath({ inShop: true, staff: true });
        expect(path.minutes).toBe(path.rows.reduce((sum, row) => sum + row.minutes, 0));
    });
});

describe("ownerNameGuess", () => {
    it("asks again when the name is the shop's, which signup put there («هلا lmi»)", () => {
        expect(ownerNameGuess("lmi", ["lmi", "lmi"])).toBe("");
        expect(ownerNameGuess("  Perfume   House ", ["perfume house", null])).toBe("");
        expect(ownerNameGuess("lmi", ["", "LMI"])).toBe("");
    });

    it("keeps a real name, tidied", () => {
        expect(ownerNameGuess("  علي   حسن ", ["lmi", "lmi"])).toBe("علي حسن");
    });

    it("asks when there is no name", () => {
        expect(ownerNameGuess(null, ["lmi"])).toBe("");
        expect(ownerNameGuess("   ", [])).toBe("");
    });

    it("greets by the first name", () => {
        expect(firstName("علي حسن")).toBe("علي");
        expect(firstName("")).toBe("");
    });
});
