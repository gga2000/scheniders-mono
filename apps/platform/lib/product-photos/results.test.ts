import { describe, expect, it } from "vitest";
import { byNews, perHundred, sidesOf, testProgress, verdictOf, type PhotoResult } from "./results";

const none = { seen: 0, bought: 0 };
const START = "2026-12-01T00:00:00Z";
const result = (over: Partial<PhotoResult> = {}): PhotoResult => ({
    id: "r", product_id: "p", old_url: "old.jpg", new_url: "new.jpg", started_at: START, in_use: true, test_started_at: null, test_ended_at: null, winner: null,
    before: { seen: 860, bought: 17 }, after: { seen: 412, bought: 21 }, test_old: none, test_new: none, ...over,
});

describe("did the new photo sell more", () => {
    it("says orders of every 100 visitors", () => {
        expect(perHundred({ seen: 860, bought: 17 })).toBe(2);
        expect(perHundred({ seen: 412, bought: 21 })).toBe(5.1);
        expect(perHundred({ seen: 100, bought: 34 })).toBe(34);
        expect(perHundred(none)).toBe(0);
    });

    it("says more or less only when it is more than chance", () => {
        expect(verdictOf(result())).toEqual({ kind: "more", fair: false });
        expect(verdictOf(result({ before: { seen: 412, bought: 21 }, after: { seen: 860, bought: 17 } })).kind).toBe("less");
        expect(verdictOf(result({ after: { seen: 412, bought: 9 } })).kind).toBe("same");
        // One family more is no news.
        expect(verdictOf(result({ before: { seen: 400, bought: 0 }, after: { seen: 400, bought: 3 } })).kind).toBe("same");
        expect(verdictOf(result({ before: { seen: 400, bought: 0 }, after: { seen: 400, bought: 0 } })).kind).toBe("same");
    });

    it("waits for enough visitors, and compares with nobody when nobody was there", () => {
        expect(verdictOf(result({ after: { seen: 84, bought: 9 } })).kind).toBe("waiting");
        expect(verdictOf(result({ before: { seen: 20, bought: 2 } })).kind).toBe("no_before");
    });

    it("lets a fair test speak before the days before and after", () => {
        const test = { test_started_at: START, test_old: { seen: 219, bought: 5 }, test_new: { seen: 226, bought: 11 } };
        const running = result(test);
        expect(verdictOf(running).kind).toBe("testing");
        expect(sidesOf(running)).toEqual({ old: test.test_old, new: test.test_new });
        const lost = result({ ...test, test_ended_at: "2026-12-05T00:00:00Z", winner: "old", in_use: false });
        expect(verdictOf(lost)).toEqual({ kind: "less", fair: true });
        expect(sidesOf(lost).old).toBe(test.test_old);
        // Stopped by the merchant, it says nothing.
        expect(verdictOf(result({ ...test, test_ended_at: "2026-12-05T00:00:00Z" }))).toEqual({ kind: "more", fair: false });
    });

    it("shows a test as far as its slower half: its days or its orders", () => {
        const running = result({ test_started_at: START, test_old: { seen: 219, bought: 5 }, test_new: { seen: 226, bought: 5 } });
        const after = (days: number) => testProgress(running, Date.parse(START) + days * 86_400_000);
        expect(after(-1)).toBe(0);
        expect(after(0.75)).toBe(0.25);
        expect(after(9)).toBe(0.5);
    });

    it("tells the wins first, and the newest first among them", () => {
        const list = [result({ id: "wait", after: none }), result({ id: "old-win" }), result({ id: "new-win", started_at: "2026-12-09T00:00:00Z" }), result({ id: "loss", winner: "old" })];
        expect(byNews(list).map(({ id }) => id)).toEqual(["new-win", "old-win", "loss", "wait"]);
    });
});
