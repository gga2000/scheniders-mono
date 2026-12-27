import { afterEach, describe, expect, it, vi } from "vitest";
import { moneyDaySchema, receiptsDecided, sourceRows } from "./money-in-day";

/*
 * The Today tab (Ali's yes 29 Nov, r1) reads one Baghdad day: the day asked
 * for must be a real one, not after today, and every way money comes in has
 * its row, with nothing when it brought nothing.
 */

afterEach(() => {
  vi.useRealTimers();
});

describe("the day the Today tab asks for", () => {
  it("is a real calendar day, today or before, on the Baghdad clock", () => {
    vi.useFakeTimers();
    // 22:30 UTC on the 28th is already the 29th in Baghdad.
    vi.setSystemTime(new Date("2026-11-28T22:30:00Z"));
    expect(moneyDaySchema.safeParse("2026-11-29").success).toBe(true);
    expect(moneyDaySchema.safeParse("2026-11-01").success).toBe(true);
    expect(moneyDaySchema.safeParse("2026-11-30").error?.issues[0]?.message).toBe("Pick today or an earlier day");
    expect(moneyDaySchema.safeParse("2026-02-30").error?.issues[0]?.message).toBe("That day is not on the calendar");
    expect(moneyDaySchema.safeParse("29-11-2026").success).toBe(false);
    expect(moneyDaySchema.safeParse("2026-11-29T00:00").success).toBe(false);
  });
});

describe("the day's money by how it came", () => {
  it("lists every source in order, with nothing for one that brought nothing", () => {
    expect(sourceRows({ by_source: [{ source: "by_hand", count: 1, iqd: 25000 }, { source: "qi_card", count: 2, iqd: 18000 }] })).toEqual([
      { source: "qi_card", count: 2, iqd: 18000 },
      { source: "zain_cash", count: 0, iqd: 0 },
      { source: "qi_online", count: 0, iqd: 0 },
      { source: "by_hand", count: 1, iqd: 25000 },
      { source: "other", count: 0, iqd: 0 },
    ]);
  });
});

it("counts the transfer receipts decided that day, refused ones too, and no other money", () => {
  expect(receiptsDecided({ by_source: [{ source: "qi_card", count: 2, iqd: 18000 }, { source: "zain_cash", count: 3, iqd: 27000 }, { source: "by_hand", count: 9, iqd: 1 }], refused_count: 4 })).toBe(9);
});
