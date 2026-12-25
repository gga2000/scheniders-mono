import { describe, expect, it } from "vitest";
import { endOf, seasonNow, shownDay } from "./seasons";

const on = (day: string) => seasonNow(Date.parse(`${day}T12:00:00+03:00`));

describe("the season a shop is offered photos for", () => {
    it.each([
        ["2026-12-01", { season: "winter", inDays: 20, ends: "2027-03-01" }],
        ["2026-12-25", { season: "winter", inDays: 0, ends: "2027-03-01" }],
        ["2027-02-07", { season: "ramadan", inDays: 1, ends: "2027-03-09" }],
        ["2027-03-01", { season: "eid", inDays: 8, ends: "2027-03-14" }],
        ["2027-03-16", { season: "newroz", inDays: 5, ends: "2027-03-27" }],
        ["2027-05-16", { season: "eid", inDays: 0, ends: "2027-05-22" }],
    ])("on %s", (day, season) => expect(on(day)).toEqual(season));

    it("offers none between seasons", () => {
        expect(on("2027-04-15")).toBeNull();
        expect(on("2027-09-01")).toBeNull();
    });

    it("goes by the day in Baghdad", () => {
        expect(seasonNow(Date.parse("2026-11-30T20:59:00Z"))).toBeNull();
        expect(seasonNow(Date.parse("2026-11-30T21:00:00Z"))?.season).toBe("winter");
    });

    it("has an end only while it is offered", () => {
        const now = Date.parse("2026-12-25T09:00:00Z");
        expect(endOf("winter", now)).toBe("2027-03-01");
        expect(endOf("eid", now)).toBeNull();
        expect(shownDay("2027-03-01")).toBe("1/3");
    });
});
