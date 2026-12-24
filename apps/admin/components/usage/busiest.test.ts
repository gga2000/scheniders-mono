import { describe, expect, it } from "vitest";
import { busiestHours, busiestWeekday, hoursInWords, tooFewWords, weekdayOrders } from "./busiest";

const hours = (counts: Record<number, number>) => Array.from({ length: 24 }, (_, hour) => counts[hour] ?? 0);

describe("hoursInWords", () => {
  it.each([
    [21, 23, "9 to 11 at night"],
    [23, 25, "11 to 1 at night"],
    [22, 24, "10 to 12 at night"],
    [0, 2, "12 to 2 at night"],
    [11, 13, "11 in the morning to 1 in the afternoon"],
    [18, 20, "6 to 8 in the evening"],
    [19, 21, "7 in the evening to 9 at night"],
    [9, 11, "9 to 11 in the morning"],
  ])("says %i to %i as people do", (start, end, words) => {
    expect(hoursInWords(start, end)).toBe(words);
  });
});

describe("busiestHours", () => {
  it("names the two hours in a row with the most orders, not the single highest", () => {
    const busiest = busiestHours(hours({ 9: 50, 20: 40, 21: 45, 22: 30 }));
    expect(busiest).toMatchObject({ hours: [20, 21], words: "8 to 10 at night" });
    expect(busiest?.share).toBeCloseTo(85 / 165);
  });

  it("carries on past midnight", () => {
    expect(busiestHours(hours({ 23: 80, 0: 70, 12: 60 }))).toMatchObject({ hours: [23, 0], words: "11 to 1 at night" });
  });

  it("names nothing on too few orders", () => {
    expect(busiestHours(hours({ 21: 99 }))).toBeNull();
    expect(busiestHours(hours({ 21: 100 }))).not.toBeNull();
    expect(tooFewWords(1)).toBe("Only 1 order so far. From 100 on, this names the busiest.");
  });
});

describe("weekdays", () => {
  // 20 Dec 2026 is a Sunday.
  const days = [
    { date: "2026-12-18", count: 70 },
    { date: "2026-12-20", count: 20 },
    { date: "2026-12-25", count: 30 },
  ];

  it("adds each weekday's days up, Sunday first", () => {
    const weekdays = weekdayOrders(days);
    expect(weekdays.map((d) => d.count)).toEqual([20, 0, 0, 0, 0, 100, 0]);
    expect(busiestWeekday(weekdays)?.name).toBe("Friday");
  });

  it("names no weekday on too few orders or when two share the top", () => {
    expect(busiestWeekday(weekdayOrders(days.slice(1)))).toBeNull();
    expect(busiestWeekday(weekdayOrders([{ date: "2026-12-18", count: 80 }, { date: "2026-12-20", count: 80 }]))).toBeNull();
  });
});
