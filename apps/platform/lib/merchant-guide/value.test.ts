import { describe, expect, it } from "vitest";
import { BAND_ORDERS, OLD_PER_ORDER, bandSaving, daySaving, hoursAndMinutes, ordersSavedMinutes } from "./value";

describe("what Fermi gives back (Ali's minutes, 16 Dec)", () => {
    it("counts 14 minutes an order the old way, chat left out", () => {
        expect(OLD_PER_ORDER).toBe(14);
    });

    it("gives a 20-order day back more than 5 hours, 150 hours a month", () => {
        const day = daySaving(20);
        expect(day.oldMinutes).toBe(325);
        expect(day.fermiMinutes).toBe(20);
        expect(day.savedHoursPerDay).toBe(5);
        expect(day.savedHoursPerMonth).toBe(150);
    });

    it("never rounds a promise up", () => {
        const day = daySaving(5);
        expect(day.savedMinutes).toBe(110);
        expect(day.savedHoursPerDay).toBe(1);
        expect(day.savedHoursPerMonth).toBe(50);
    });

    it("counts 13 minutes back for every order Fermi handled", () => {
        expect(ordersSavedMinutes(0)).toBe(0);
        expect(ordersSavedMinutes(1)).toBe(13);
        expect(hoursAndMinutes(ordersSavedMinutes(10))).toEqual({ hours: 2, minutes: 10 });
    });

    it("reads each answer as a day of orders", () => {
        expect(bandSaving("10_30").orders).toBe(BAND_ORDERS["10_30"]);
        expect(bandSaving("30_plus").savedHoursPerDay).toBe(9);
    });
});
