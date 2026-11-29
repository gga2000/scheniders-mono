import { describe, expect, it } from "vitest";
import {
  deliveryOptions,
  findDeliveryOption,
  parseDeliverySchedule,
  takingOrdersToday,
} from "./delivery-schedule";

const EVERY_DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const setting = {
  enabled: true,
  windows: [
    { id: "eve", days: [...EVERY_DAY], from: "17:00", to: "20:00" },
    { id: "morn", days: ["sat", "sun", "mon", "tue", "wed", "thu"], from: "10:00", to: "13:00" },
  ],
  same_day_cutoff: "14:00",
  closed_dates: [] as string[],
  days_ahead: 3,
};

/** A Baghdad wall time (UTC+3) as an instant. */
const at = (local: string) => new Date(`${local}:00+03:00`);

describe("parseDeliverySchedule", () => {
  it("is off unless enabled with a usable window", () => {
    expect(parseDeliverySchedule(undefined)).toBeNull();
    expect(parseDeliverySchedule({ ...setting, enabled: false })).toBeNull();
    expect(parseDeliverySchedule({ enabled: true, windows: [] })).toBeNull();
    expect(parseDeliverySchedule({ enabled: true, windows: [{ id: "x", days: ["sun"], from: "20:00", to: "17:00" }] })).toBeNull();
  });

  it("drops malformed windows and duplicate ids, and sorts by start", () => {
    const s = parseDeliverySchedule({
      enabled: true,
      windows: [
        { id: "eve", days: ["sun"], from: "17:00", to: "20:00" },
        { id: "bad", days: ["someday"], from: "10:00", to: "12:00" },
        { id: "eve", days: ["mon"], from: "09:00", to: "10:00" },
        { id: "morn", days: ["sun"], from: "10:00", to: "13:00" },
      ],
      closed_dates: ["2026-12-01", "not a date"],
      days_ahead: 99,
    });
    expect(s?.windows.map((w) => w.id)).toEqual(["morn", "eve"]);
    expect([...(s?.closed ?? [])]).toEqual(["2026-12-01"]);
    expect(s?.daysAhead).toBe(14);
  });
});

describe("deliveryOptions", () => {
  const s = parseDeliverySchedule(setting);
  if (!s) throw new Error("fixture must parse");

  it("offers today's later windows before the cut-off, then the next days", () => {
    // Sunday 29 Nov 2026, 11:30 in Baghdad: the morning window has started.
    const opts = deliveryOptions(s, at("2026-11-29T11:30"));
    expect(opts.slice(0, 3).map((o) => `${o.date} ${o.window_id}`)).toEqual([
      "2026-11-29 eve",
      "2026-11-30 morn",
      "2026-11-30 eve",
    ]);
    expect(opts[0]?.offset).toBe(0);
    expect(takingOrdersToday(s, at("2026-11-29T11:30"))).toBe(true);
  });

  it("never offers today after the cut-off", () => {
    const opts = deliveryOptions(s, at("2026-11-29T14:00"));
    expect(opts.some((o) => o.offset === 0)).toBe(false);
    expect(opts[0]?.date).toBe("2026-11-30");
    expect(takingOrdersToday(s, at("2026-11-29T14:00"))).toBe(false);
  });

  it("reads the day in Baghdad, not UTC", () => {
    // 23:30 UTC on the 28th is 02:30 on the 29th in Baghdad.
    const opts = deliveryOptions(s, new Date("2026-11-28T23:30:00Z"));
    expect(opts[0]?.date).toBe("2026-11-29");
  });

  it("skips closed dates and weekdays a window does not run", () => {
    const closed = parseDeliverySchedule({ ...setting, closed_dates: ["2026-11-30"] });
    if (!closed) throw new Error("must parse");
    // Friday 4 Dec: only the evening window runs on Fridays.
    const fri = deliveryOptions(closed, at("2026-12-03T15:00")).filter((o) => o.date === "2026-12-04");
    expect(fri.map((o) => o.window_id)).toEqual(["eve"]);
    expect(deliveryOptions(closed, at("2026-11-29T15:00")).some((o) => o.date === "2026-11-30")).toBe(false);
  });

  it("finds a choice only while it is open", () => {
    const choice = { date: "2026-11-29", window_id: "eve" };
    expect(findDeliveryOption(s, choice, at("2026-11-29T13:59"))?.from).toBe("17:00");
    expect(findDeliveryOption(s, choice, at("2026-11-29T14:01"))).toBeNull();
    expect(findDeliveryOption(s, { date: "2026-11-30", window_id: "nope" }, at("2026-11-29T10:00"))).toBeNull();
  });
});
