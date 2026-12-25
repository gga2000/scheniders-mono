import { describe, expect, it, vi } from "vitest";

/*
 * The trial card's clock: day N of the trial's whole length and the days
 * left, from the exact end, so the two never add past the trial's length.
 */

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-team-size", () => ({ useTeamSize: () => null }));

const { trialClock } = await import("./trial-stops");

const HOUR = 3_600_000;
const end = "2026-12-13T09:00:00+00:00";
const at = (hoursBeforeEnd: number) => Date.parse(end) - hoursBeforeEnd * HOUR;

describe("trialClock", () => {
    it("counts calendar days left and keeps the trial at 7 days", () => {
        // 5 days and 2 hours in, 1 day and 22 hours left.
        expect(trialClock({ trial_ends_at: end, elapsed_days: 5 + 2 / 24 }, at(46))).toEqual({ left: 2, total: 7 });
    });

    it("says 1 the evening before, and 0 (ends today) on the last day", () => {
        expect(trialClock({ trial_ends_at: end, elapsed_days: 6.4 }, at(14))).toEqual({ left: 1, total: 7 });
        expect(trialClock({ trial_ends_at: end, elapsed_days: 6.8 }, at(4))).toEqual({ left: 0, total: 7 });
    });

    it("says 0 left once the end has passed, never a negative day", () => {
        expect(trialClock({ trial_ends_at: end, elapsed_days: 7.2 }, at(-5))).toEqual({ left: 0, total: 7 });
    });

    it("has no clock when the end is not known", () => {
        expect(trialClock({ trial_ends_at: null, elapsed_days: 3 }, at(0))).toBeNull();
        expect(trialClock({ trial_ends_at: "not a date", elapsed_days: 3 }, at(0))).toBeNull();
    });
});
