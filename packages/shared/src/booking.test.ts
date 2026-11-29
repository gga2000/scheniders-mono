import { describe, expect, it } from "vitest";
import {
  addDays,
  baghdadDate,
  baghdadMinutes,
  bookingSettings,
  clock12,
  dayPart,
  daySummaries,
  freeTimesFrom,
  nextFreeSlot,
  slotInstant,
  slotsForDay,
  staffHoursFromDays,
  staffWorkDays,
  takersFor,
  weekdayOf,
  type BookingStaff,
  type BusyInterval,
  type SlotQuery,
} from "./booking";

// Saturday to Thursday 10:00 to 20:00, Friday closed: the concept's week.
const WEEK = {
  sat: { open: "10:00", close: "20:00" },
  sun: { open: "10:00", close: "20:00" },
  mon: { open: "10:00", close: "20:00" },
  tue: { open: "10:00", close: "20:00" },
  wed: { open: "10:00", close: "20:00" },
  thu: { open: "10:00", close: "20:00" },
  fri: null,
};
const settings = bookingSettings({ hours: WEEK, step_minutes: 30, min_notice_minutes: 60 });
if (!settings) throw new Error("settings");

// Sunday 29 Nov 2026, 08:00 in Baghdad.
const MON = "2026-11-30";
const NOW = slotInstant("2026-11-29", 8 * 60);

const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return slotInstant(date, (h ?? 0) * 60 + (m ?? 0));
};
const busy = (staff_id: string | null, date: string, from: string, to: string): BusyInterval => ({
  staff_id,
  start: at(date, from),
  end: at(date, to),
});

function q(over: Partial<SlotQuery> = {}): SlotQuery {
  if (!settings) throw new Error("settings");
  return { settings, staff: [], serviceIds: ["cut", "nails"], minutes: 105, choice: "any", busy: [], nowMs: NOW, ...over };
}

const free = (slots: ReturnType<typeof slotsForDay>) => slots.filter((s) => s.free).map((s) => clock12(s.start));

describe("Baghdad days", () => {
  it("reads and writes Baghdad wall time at UTC+3", () => {
    expect(new Date(slotInstant(MON, 10 * 60)).toISOString()).toBe("2026-11-30T07:00:00.000Z");
    // 22:30 UTC on the 29th is already the 30th in Baghdad.
    const late = Date.parse("2026-11-29T22:30:00Z");
    expect(baghdadDate(late)).toBe("2026-11-30");
    expect(baghdadMinutes(late)).toBe(90);
    expect(weekdayOf("2026-12-04")).toBe("fri");
    expect(addDays("2026-11-30", 2)).toBe("2026-12-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("bookingSettings", () => {
  it("offers nothing until the store has an open day", () => {
    expect(bookingSettings(undefined)).toBeNull();
    expect(bookingSettings({ hours: { fri: null } })).toBeNull();
    expect(bookingSettings({ hours: { sat: { open: "20:00", close: "10:00" } } })).toBeNull();
  });

  it("falls back to the defaults for anything out of range", () => {
    const s = bookingSettings({ hours: WEEK, step_minutes: 20, buffer_minutes: -5, horizon_days: 500 });
    expect(s?.step).toBe(30);
    expect(s?.buffer).toBe(0);
    expect(s?.horizonDays).toBe(14);
    expect(s?.minNotice).toBe(60);
    expect(s?.cancelNotice).toBe(180);
  });
});

describe("slotsForDay", () => {
  it("60 + 45 minutes only offers times with 105 free minutes before closing", () => {
    const slots = slotsForDay(q(), MON);
    expect(clock12(slots[0]?.start ?? 0)).toBe("10:00");
    // 18:00 + 105 = 19:45 fits; 18:30 + 105 = 20:15 does not.
    expect(clock12(slots[slots.length - 1]?.start ?? 0)).toBe("6:00");
    expect(slots.every((s) => s.start + 105 <= 20 * 60)).toBe(true);
  });

  it("and only times that end before the next booking", () => {
    const slots = slotsForDay(q({ busy: [busy(null, MON, "13:00", "14:00")] }), MON);
    // 11:00 + 105 = 12:45 is free; 11:30 + 105 = 13:15 runs into the booking.
    expect(slots.find((s) => s.start === 11 * 60)?.free).toBe(true);
    expect(slots.find((s) => s.start === 11 * 60 + 30)?.free).toBe(false);
    expect(slots.find((s) => s.start === 13 * 60 + 30)?.free).toBe(false);
    expect(slots.find((s) => s.start === 14 * 60)?.free).toBe(true);
  });

  it("keeps the buffer after a booking", () => {
    if (!settings) throw new Error("settings");
    const buffered = { ...settings, buffer: 15 };
    const slots = slotsForDay(q({ settings: buffered, minutes: 30, busy: [busy(null, MON, "10:00", "11:00")] }), MON);
    expect(slots.find((s) => s.start === 11 * 60)?.free).toBe(false);
    expect(slots.find((s) => s.start === 11 * 60 + 30)?.free).toBe(true);
  });

  it("never offers Friday, the past, or times inside the minimum notice", () => {
    expect(slotsForDay(q(), "2026-12-04")).toEqual([]);
    // Sunday at 08:00 with an hour's notice: from 10:00. At 12:10, from 13:30.
    expect(clock12(slotsForDay(q({ serviceIds: ["blow"], minutes: 30 }), "2026-11-29")[0]?.start ?? 0)).toBe("10:00");
    const noon = slotInstant("2026-11-29", 12 * 60 + 10);
    expect(clock12(slotsForDay(q({ minutes: 30, nowMs: noon }), "2026-11-29")[0]?.start ?? 0)).toBe("1:30");
  });

  describe("with staff", () => {
    const maryam: BookingStaff = { id: "m", name: "مريم", service_ids: ["cut", "facial"] };
    const zahraa: BookingStaff = { id: "z", name: "زهراء", service_ids: ["cut", "nails"] };
    const all: BookingStaff = { id: "a", name: "آية", service_ids: [], hours: { mon: { open: "14:00", close: "18:00" } } };

    it("only offers people who do every chosen service", () => {
      // Cut + nails: only Zahraa and Aya (who does everything).
      const slots = slotsForDay(q({ staff: [maryam, zahraa, all], busy: [busy("z", MON, "10:00", "20:00")] }), MON);
      // Zahraa is booked all day; Aya works 14:00 to 18:00 on Monday.
      expect(free(slots)).toEqual(["2:00", "2:30", "3:00", "3:30", "4:00"]);
      expect(slots.find((s) => s.free)?.staffId).toBe("a");
    });

    it("with any free staff, a time is free if one of them can do it then", () => {
      const slots = slotsForDay(
        q({ staff: [zahraa, all], busy: [busy("z", MON, "14:00", "16:00"), busy("a", MON, "16:00", "18:00")] }),
        MON,
      );
      // 14:00: Zahraa busy, Aya free until 16:00 (105 min fits until 15:45).
      expect(slots.find((s) => s.start === 14 * 60)).toEqual({ start: 14 * 60, free: true, staffId: "a" });
      // 15:00: Zahraa busy until 16:00, Aya's run would end 16:45 into her booking.
      expect(slots.find((s) => s.start === 15 * 60)?.free).toBe(false);
      expect(slots.find((s) => s.start === 16 * 60)).toEqual({ start: 16 * 60, free: true, staffId: "z" });
    });

    it("a chosen staff member only gets their own times", () => {
      const slots = slotsForDay(q({ staff: [zahraa, all], choice: "a" }), MON);
      expect(free(slots)[0]).toBe("2:00");
      // A staff member who does not do the services offers nothing.
      expect(slotsForDay(q({ staff: [maryam, zahraa], choice: "m" }), MON)).toEqual([]);
    });

    it("a booking with no staff (made before staff were added) blocks everyone", () => {
      const slots = slotsForDay(q({ staff: [zahraa, all], minutes: 30, busy: [busy(null, MON, "14:00", "15:00")] }), MON);
      expect(slots.find((s) => s.start === 14 * 60)?.free).toBe(false);
    });
  });
});

describe("days, next free and the server check", () => {
  it("marks closed and full days and counts free times", () => {
    const days = daySummaries(q({ busy: [busy(null, MON, "10:00", "20:00")] }));
    expect(days).toHaveLength(14);
    expect(days[0]).toMatchObject({ date: "2026-11-29", status: "open" });
    expect(days[1]).toMatchObject({ date: MON, status: "full", free: 0 });
    expect(days.find((d) => d.weekday === "fri")?.status).toBe("closed");
  });

  it("finds the soonest free time", () => {
    const sunFull = busy(null, "2026-11-29", "10:00", "20:00");
    expect(nextFreeSlot(q({ busy: [sunFull] }))).toEqual({ date: MON, slot: { start: 600, free: true, staffId: null } });
  });

  it("accepts only a free time on the grid, within the days ahead", () => {
    const staff: BookingStaff[] = [
      { id: "z", name: "زهراء", service_ids: [] },
      { id: "a", name: "آية", service_ids: [] },
    ];
    expect(takersFor(q({ staff }), MON, 10 * 60).map((s) => s.id)).toEqual(["z", "a"]);
    expect(takersFor(q({ staff, busy: [busy("z", MON, "10:00", "11:00")] }), MON, 10 * 60).map((s) => s.id)).toEqual(["a"]);
    expect(takersFor(q({ staff }), MON, 10 * 60 + 10)).toEqual([]);
    expect(takersFor(q({ staff }), "2026-12-04", 10 * 60)).toEqual([]);
    expect(takersFor(q({ staff }), "2026-12-20", 10 * 60)).toEqual([]);
  });

  it("offers the next free times when one was taken", () => {
    const taken = busy(null, MON, "10:00", "17:00");
    const next = freeTimesFrom(q({ busy: [taken], minutes: 60 }), MON, 3);
    expect(next.map((t) => `${t.date} ${clock12(t.start)}`)).toEqual([`${MON} 5:00`, `${MON} 5:30`, `${MON} 6:00`]);
  });
});

describe("words", () => {
  it("reads times as 12-hour with the part of the day", () => {
    expect(clock12(10 * 60)).toBe("10:00");
    expect(clock12(12 * 60 + 30)).toBe("12:30");
    expect(clock12(13 * 60)).toBe("1:00");
    expect(dayPart(11 * 60 + 30)).toBe("morning");
    expect(dayPart(12 * 60)).toBe("afternoon");
    expect(dayPart(17 * 60)).toBe("evening");
  });
});

describe("a staff member's days", () => {
  it("every day is the store's hours; a day off closes only that day", () => {
    expect(staffHoursFromDays(["sun", "mon", "tue", "wed", "thu", "fri", "sat"])).toBeNull();
    const hours = staffHoursFromDays(["sat", "mon", "tue", "wed", "thu"]);
    expect(hours?.sun).toBeNull();
    expect(staffWorkDays(hours)).toEqual(["mon", "tue", "wed", "thu", "sat"]);
    expect(staffWorkDays(null)).toHaveLength(7);
  });

  it("a working day keeps the store's own open and close", () => {
    const ali: BookingStaff = { id: "ali", name: "Ali", service_ids: [], hours: staffHoursFromDays(["mon"]) };
    const slots = slotsForDay(q({ staff: [ali], minutes: 30 }), MON);
    expect(clock12(slots[0]?.start ?? 0)).toBe("10:00");
    expect(slots.every((s) => s.start + 30 <= 20 * 60)).toBe(true);
    expect(slotsForDay(q({ staff: [ali], minutes: 30 }), addDays(MON, 1))).toEqual([]);
  });
});
