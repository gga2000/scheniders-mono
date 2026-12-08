import { describe, expect, it } from "vitest";
import { baghdadDay, baghdadDayStart, datesDraftOf, datesToSave, scheduleOf, shortDay } from "./offer-dates";

// 8 Dec 2026 10:00 Baghdad.
const NOW = Date.parse("2026-12-08T07:00:00Z");
const DAY = 86_400_000;

describe("offer dates", () => {
    it("reads days in Baghdad time", () => {
        // 22:30 UTC is already the next day in Baghdad.
        expect(baghdadDay(Date.parse("2026-12-08T22:30:00Z"))).toBe("2026-12-09");
        expect(baghdadDayStart("2026-12-09")).toBe(Date.parse("2026-12-08T21:00:00Z"));
        expect(baghdadDayStart("2026-02-31")).toBeNull();
        expect(baghdadDayStart("tomorrow")).toBeNull();
    });

    it("from now with no end saves nothing", () => {
        expect(datesToSave({ start: "now", startDay: "", end: "never", endDay: "" }, NOW)).toEqual({ starts_at: null, ends_at: null });
    });

    it("a picked last day ends at the start of the next day", () => {
        expect(datesToSave({ start: "now", startDay: "", end: "day", endDay: "2026-12-31" }, NOW)).toEqual({
            starts_at: null,
            ends_at: "2026-12-31T21:00:00.000Z",
        });
    });

    it("a week runs 7 days from the start; end of month closes at midnight of the 1st", () => {
        const week = datesToSave({ start: "day", startDay: "2026-12-20", end: "week", endDay: "" }, NOW);
        expect(week).toEqual({ starts_at: "2026-12-19T21:00:00.000Z", ends_at: "2026-12-26T21:00:00.000Z" });
        const month = datesToSave({ start: "now", startDay: "", end: "month_end", endDay: "" }, NOW);
        expect(month).toEqual({ starts_at: null, ends_at: "2026-12-31T21:00:00.000Z" });
    });

    it("refuses a last day before the start or in the past", () => {
        expect(datesToSave({ start: "day", startDay: "2026-12-20", end: "day", endDay: "2026-12-10" }, NOW)).toEqual({ problem: "end_before_start" });
        expect(datesToSave({ start: "now", startDay: "", end: "day", endDay: "2026-12-01" }, NOW)).toEqual({ problem: "ended" });
        expect(datesToSave({ start: "day", startDay: "", end: "never", endDay: "" }, NOW)).toEqual({ problem: "start_day" });
    });

    it("keeps a running offer's start when it is edited", () => {
        const started = "2026-12-01T21:00:00.000Z";
        const draft = datesDraftOf({ starts_at: started, ends_at: null }, NOW);
        expect(draft.start).toBe("now");
        expect(datesToSave(draft, NOW, started)).toEqual({ starts_at: started, ends_at: null });
    });

    it("reads a saved end back as its last day", () => {
        expect(datesDraftOf({ starts_at: null, ends_at: "2026-12-31T21:00:00.000Z" }, NOW)).toMatchObject({ end: "day", endDay: "2026-12-31" });
    });

    it("says where an offer stands today", () => {
        expect(scheduleOf({ starts_at: null, ends_at: null }, NOW)).toEqual({ state: "always" });
        expect(scheduleOf({ starts_at: new Date(NOW + 2 * DAY).toISOString(), ends_at: null }, NOW)).toEqual({ state: "soon", startsDay: "2026-12-10" });
        expect(scheduleOf({ starts_at: null, ends_at: new Date(NOW - 1).toISOString() }, NOW)).toEqual({ state: "ended" });
        expect(scheduleOf({ starts_at: null, ends_at: "2026-12-10T21:00:00.000Z" }, NOW)).toEqual({ state: "live", daysLeft: 3, endsDay: "2026-12-10" });
        expect(shortDay("2026-12-01")).toBe("1/12");
    });

    it("keeps an exact saved end while its last day is unchanged, and moves it when the day changes", () => {
        const weekEnd = "2026-12-15T07:00:00.000Z"; // «بعد أسبوع» from 8 Dec 10:00 Baghdad
        const draft = datesDraftOf({ starts_at: null, ends_at: weekEnd }, NOW);
        expect(draft).toMatchObject({ end: "day", endDay: "2026-12-15" });
        expect(datesToSave(draft, NOW, null, weekEnd)).toEqual({ starts_at: null, ends_at: weekEnd });
        expect(datesToSave({ ...draft, endDay: "2026-12-16" }, NOW, null, weekEnd)).toEqual({ starts_at: null, ends_at: "2026-12-16T21:00:00.000Z" });
    });

    it("an ended offer can still be saved off with its end kept, never switched on", () => {
        const end = new Date(NOW - 2 * DAY).toISOString();
        const draft = datesDraftOf({ starts_at: null, ends_at: end }, NOW);
        expect(datesToSave(draft, NOW, null, end)).toEqual({ problem: "ended" });
        expect(datesToSave(draft, NOW, null, end, true)).toEqual({ starts_at: null, ends_at: end });
    });

    it("an ended offer saved off cannot end before the start it keeps", () => {
        const start = new Date(NOW - 2 * DAY).toISOString();
        const end = new Date(NOW - 5 * DAY).toISOString();
        expect(datesToSave({ start: "now", startDay: "2026-12-08", end: "day", endDay: "2026-12-02" }, NOW, start, end, true)).toEqual({ problem: "end_before_start" });
    });
});

