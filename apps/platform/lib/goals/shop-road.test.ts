import { describe, expect, it } from "vitest";
import { newStage, nextStage, stageOf, wayToNext, type ShopRoad } from "./shop-road";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const AT = [1, 25, 100, 500, 1_000, 5_000, 10_000];
/** A shop with so many delivered orders whose last stage was noticed `days` ago. */
const road = (delivered: number, stage: number, days = 0): ShopRoad => ({
    delivered,
    stages: AT.map((at, i) => {
        const reached = i < stage;
        return { at, reached_at: reached ? "2026-05-01T10:00:00Z" : null, noticed_at: reached ? new Date(NOW - days * 86_400_000).toISOString() : null };
    }),
});

describe("the road of a shop", () => {
    it("begins with the first delivery", () => {
        expect(stageOf(road(0, 0))).toBe(0);
        expect(nextStage(road(0, 0))).toEqual({ stage: 1, left: 1 });
    });

    it("says what is left to the stage ahead, and how much of the way is behind", () => {
        expect(nextStage(road(3_606, 5))).toEqual({ stage: 6, left: 1_394 });
        expect(wayToNext(road(3_000, 5))).toBe(0.5);
    });

    it("ends at the head of the merchants", () => {
        expect(nextStage(road(12_000, 7))).toBeNull();
        expect(wayToNext(road(12_000, 7))).toBe(1);
    });

    it("keeps its stage when returns take the count under it", () => {
        const back = road(498, 4);
        expect(stageOf(back)).toBe(4);
        expect(wayToNext(back)).toBe(0);
    });

    it("tells only the stage it stands on, and only while that is news", () => {
        expect(newStage(road(3_606, 5), NOW)).toBe(5);
        expect(newStage(road(3_606, 5, 6), NOW)).toBe(5);
        expect(newStage(road(3_606, 5, 8), NOW)).toBeNull();
        expect(newStage(road(0, 0), NOW)).toBeNull();
    });
});
