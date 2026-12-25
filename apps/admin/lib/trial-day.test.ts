import { describe, expect, it } from "vitest";
import { TRIAL_CALL_DAY, trialDay } from "./trial-day";
import { SUPPORT_TASK_LABELS, SUPPORT_TASK_LABELS_AR } from "./support";
import { TRIAL_FILTER_LABEL, TRIAL_FILTER_LABEL_AR } from "./trial-pipeline";
import { newestDefinition } from "./sql-migrations.test-data";

/*
 * The 7-day track said Day 5 while the list said Day 4 for one shop (board
 * idea 15, 24 Dec 2026). One counting for both: sign-up day is Day 1.
 */

const at = (time: string) => Date.parse(`${time}+03:00`);

describe("trialDay around midnight in Baghdad", () => {
  it("is Day 1 from sign-up to 23:59:59 that day", () => {
    expect(trialDay("2026-12-20T00:00:00+03:00", at("2026-12-20T00:00:00"))).toBe(1);
    expect(trialDay("2026-12-20T00:00:00+03:00", at("2026-12-20T23:59:59"))).toBe(1);
    expect(trialDay("2026-12-20T23:59:59+03:00", at("2026-12-20T23:59:59"))).toBe(1);
  });

  it("is Day 2 from midnight, a second after a late sign-up", () => {
    expect(trialDay("2026-12-20T23:59:59+03:00", at("2026-12-21T00:00:00"))).toBe(2);
    expect(trialDay("2026-12-20T00:00:00+03:00", at("2026-12-21T00:00:00"))).toBe(2);
  });

  it("does not turn at midnight UTC, which is 03:00 in Baghdad", () => {
    // Signed up 01:30 Baghdad on the 20th: still the 19th in UTC.
    expect(trialDay("2026-12-19T22:30:00Z", at("2026-12-20T02:59:00"))).toBe(1);
    expect(trialDay("2026-12-19T22:30:00Z", at("2026-12-20T03:01:00"))).toBe(1);
    expect(trialDay("2026-12-19T22:30:00Z", at("2026-12-21T02:59:00"))).toBe(2);
  });

  it("counts across a year's end", () => {
    expect(trialDay("2026-12-30T12:00:00+03:00", at("2027-01-02T00:00:00"))).toBe(4);
  });

  it("is never below 1, even when the shop's clock is ahead of ours", () => {
    expect(trialDay("2026-12-21T00:00:01+03:00", at("2026-12-20T23:59:59"))).toBe(1);
  });
});

describe("the planned calls' day numbers", () => {
  it("are the days the database makes them due on", () => {
    const sql = newestDefinition("support_onboard_shops");
    const signUp = "2026-12-20T12:00:00+03:00";
    const daysAfter = (kind: string) => {
      const row = new RegExp(`'${kind}'\\s*,\\s*t\\.created_at(?:\\s*\\+\\s*interval\\s*'(\\d+) days?')?\\s*\\)`).exec(sql);
      expect(row, kind).not.toBeNull();
      return Number(row?.[1] ?? 0);
    };
    for (const kind of ["welcome_call", "store_check", "first_order"] as const) {
      const due = Date.parse(signUp) + daysAfter(kind) * 86_400_000;
      expect([kind, trialDay(signUp, due)]).toEqual([kind, TRIAL_CALL_DAY[kind]]);
    }
  });

  it("are written the same on the calls and on the Trials chips", () => {
    expect(SUPPORT_TASK_LABELS.welcome_call.hint).toMatch(/^Day 1\./);
    expect(SUPPORT_TASK_LABELS.store_check.hint).toMatch(/^Day 2\./);
    expect(SUPPORT_TASK_LABELS.first_order.hint).toMatch(/^Day 4\./);
    expect(SUPPORT_TASK_LABELS_AR.welcome_call.hint).toMatch(/^اليوم 1\./);
    expect(SUPPORT_TASK_LABELS_AR.store_check.hint).toMatch(/^اليوم 2\./);
    expect(SUPPORT_TASK_LABELS_AR.first_order.hint).toMatch(/^اليوم 4\./);
    expect([TRIAL_FILTER_LABEL.store_check_day, TRIAL_FILTER_LABEL.first_order_day]).toEqual(["Day 2", "Day 4"]);
    expect([TRIAL_FILTER_LABEL_AR.store_check_day, TRIAL_FILTER_LABEL_AR.first_order_day]).toEqual(["اليوم 2", "اليوم 4"]);
  });
});
