import { describe, expect, it } from "vitest";
import { bookingSettings, clock12, slotInstant, type BookingStaff } from "@scheniders/shared";
import { bookedCounts, bookingLength, bookingStart, busyFrom, freeStarts, itemsFor, rowsOn, stripDays, takerFor } from "./view";

const MON = "2026-11-30";
const at = (date: string, hh: number, mm = 0) => slotInstant(date, hh * 60 + mm);
const iso = (ms: number) => new Date(ms).toISOString();
const row = (id: string, staff_id: string | null, start: number, minutes: number, status = "booked") => ({
    id,
    staff_id,
    starts_at: iso(start),
    ends_at: iso(start + minutes * 60_000),
    status,
});

const settings = bookingSettings({
    hours: { mon: { open: "10:00", close: "14:00" } },
    step_minutes: 30,
    min_notice_minutes: 120,
});
if (!settings) throw new Error("settings");

describe("the bookings page's days", () => {
    it("reads the Baghdad day, start and length of a booking", () => {
        const r = row("a", null, at(MON, 0, 30), 45);
        // 00:30 in Baghdad is the evening before in UTC; it is still Monday here.
        expect(rowsOn([r], MON)).toHaveLength(1);
        expect(bookingStart(r)).toBe(30);
        expect(bookingLength(r)).toBe(45);
        expect(stripDays(MON, 3)).toEqual([MON, "2026-12-01", "2026-12-02"]);
    });

    it("counts only what is still booked", () => {
        const counts = bookedCounts([row("a", null, at(MON, 10), 30), row("b", null, at(MON, 11), 30, "cancelled")]);
        expect(counts.get(MON)).toBe(1);
    });
});

describe("free times for the merchant", () => {
    const ali: BookingStaff = { id: "ali", name: "Ali", service_ids: [] };
    const sara: BookingStaff = { id: "sara", name: "Sara", service_ids: ["nails"] };

    it("needs no notice, but leaves out the past", () => {
        const starts = freeStarts({
            settings,
            staff: [],
            serviceIds: ["cut"],
            minutes: 60,
            choice: "any",
            busy: busyFrom([row("a", null, at(MON, 11), 60)]),
            date: MON,
            nowMs: at(MON, 10, 15),
        });
        expect(starts.map((s) => clock12(s.start))).toEqual(["12:00", "12:30", "1:00"]);
    });

    it("moving a booking does not clash with itself", () => {
        const own = row("a", null, at(MON, 10), 60);
        const starts = freeStarts({ settings, staff: [], serviceIds: [], minutes: 60, choice: "any", busy: busyFrom([own], "a"), date: MON, nowMs: at(MON, 8) });
        expect(starts[0]?.start).toBe(10 * 60);
    });

    it("gives a typed time to the first able person who is free", () => {
        const busy = busyFrom([row("x", "ali", at(MON, 10), 60)]);
        expect(takerFor([ali, sara], ["nails"], "any", busy, at(MON, 10), 30)).toBe("sara");
        expect(takerFor([ali, sara], ["cut"], "any", busy, at(MON, 10), 30)).toBe("ali");
        expect(takerFor([], ["cut"], "any", busy, at(MON, 10), 30)).toBeNull();
    });

    it("keeps the chosen services in the store's order", () => {
        const services = [
            { id: "cut", name: "Cut", minutes: 60, price: 15000 },
            { id: "nails", name: "Nails", minutes: 45, price: 10000 },
        ];
        expect(itemsFor(services, ["nails", "cut"]).map((i) => i.product_id)).toEqual(["cut", "nails"]);
    });
});
