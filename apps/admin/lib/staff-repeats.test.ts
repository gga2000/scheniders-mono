import { describe, expect, it } from "vitest";
import { addRepeatSchema, repeatWords } from "./staff-repeats";

const base = { to: "11111111-1111-4111-8111-111111111111", title: "Check the new stores", at: "10:00" };

describe("a task that repeats", () => {
  it("needs its day: a weekday for a week, a date for a month, none for a day", () => {
    expect(addRepeatSchema.safeParse({ ...base, every: "day" }).success).toBe(true);
    expect(addRepeatSchema.safeParse({ ...base, every: "week", weekday: 0 }).success).toBe(true);
    expect(addRepeatSchema.safeParse({ ...base, every: "week" }).success).toBe(false);
    expect(addRepeatSchema.safeParse({ ...base, every: "month", monthday: null }).success).toBe(false);
    expect(addRepeatSchema.safeParse({ ...base, every: "day", at: "24:00" }).success).toBe(false);
  });

  it("says when it lands, with Sunday as day 0 and the 31st as the last day", () => {
    expect(repeatWords({ every: "week", weekday: 0, monthday: null, at: "10:00" }, "en")).toBe("Every Sunday at 10:00");
    expect(repeatWords({ every: "month", weekday: null, monthday: 31, at: "18:30" }, "en")).toBe("Last day of every month at 18:30");
    expect(repeatWords({ every: "day", weekday: null, monthday: null, at: "09:00" }, "ar")).toBe("كل يوم الساعة 09:00");
  });
});
