import { describe, expect, it } from "vitest";
import { dueToday, newPlan, nextWeekday, stepsOf, weeksToChoose } from "./plan-view";
import { aPlan } from "./test-rows";

const TODAY = "2026-12-31"; // a Thursday

describe("a debt in steps", () => {
    it("starts on the next such day, never today", () => {
        expect(nextWeekday(TODAY, 4)).toBe("2027-01-07");
        expect(nextWeekday(TODAY, 5)).toBe("2027-01-01");
        expect(nextWeekday(TODAY, 3)).toBe("2027-01-06");
    });

    it("offers no more weeks than there are notes", () => {
        expect(weeksToChoose(4_000_000)).toEqual({ fewest: 2, most: 16 });
        expect(weeksToChoose(30_000)).toEqual({ fewest: 2, most: 6 });
        expect(weeksToChoose(6_000)).toEqual({ fewest: 2, most: 2 });
    });

    it("is drawn as the shop will pay it", () => {
        const plan = newPlan(1_430_000, 6, "2027-01-07");
        expect(plan).toEqual({ total: 1_430_000, step: 240_000, first_on: "2027-01-07", still: 1_430_000 });
    });

    it("has nothing late before the shop says yes", () => {
        const plan = aPlan({ first_on: "2026-12-24", late: 500_000 });
        expect(stepsOf(plan, TODAY).some((step) => step.late)).toBe(false);
        expect(stepsOf({ ...plan, agreed_on: "2026-12-20" }, TODAY).filter((step) => step.late)).toHaveLength(1);
        expect(dueToday(plan, TODAY)).toBe(0);
    });

    it("knows what is left of today's step", () => {
        const plan = aPlan({ agreed_on: "2026-12-20", first_on: "2026-12-24" });
        expect(dueToday(plan, TODAY)).toBe(500_000);
        expect(dueToday({ ...plan, still: 3_300_000 }, TODAY)).toBe(300_000);
        expect(dueToday({ ...plan, still: 3_000_000 }, TODAY)).toBe(0);
        expect(dueToday(plan, "2027-01-01")).toBe(0);
        expect(dueToday(null, TODAY)).toBe(0);
    });
});
