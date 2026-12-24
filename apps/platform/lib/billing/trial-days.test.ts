import { describe, expect, it } from "vitest";
import { trialDaysLeft } from "./trial-days";

/** Trial ends Thursday 31 Dec, 18:00 in Baghdad. */
const END = "2026-12-31T15:00:00Z";
const baghdad = (day: string, hour: string): number => Date.parse(`2026-12-${day}T${hour}:00+03:00`);

describe("trialDaysLeft", () => {
    it("counts Baghdad days, the same all day long", () => {
        expect(trialDaysLeft(END, baghdad("24", "18:00"))).toBe(7);
        expect(trialDaysLeft(END, baghdad("29", "00:30"))).toBe(2);
        expect(trialDaysLeft(END, baghdad("29", "23:30"))).toBe(2);
    });

    it("says tomorrow, then today", () => {
        expect(trialDaysLeft(END, baghdad("30", "09:00"))).toBe(1);
        expect(trialDaysLeft(END, baghdad("31", "09:00"))).toBe(0);
    });

    it("has no count when the end is not known", () => {
        expect(trialDaysLeft(null)).toBeNull();
        expect(trialDaysLeft("not a date")).toBeNull();
    });
});
