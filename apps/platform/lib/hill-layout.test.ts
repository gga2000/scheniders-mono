import { describe, expect, it } from "vitest";
import { layoutHill, type HillPoint } from "../../../packages/ui/src/hill-layout";

const days = (values: number[]): HillPoint[] => values.map((value, i) => ({ label: `d${i}`, value }));

describe("layoutHill", () => {
    it("measures height from zero, so twice the orders is twice the hill", () => {
        const { points } = layoutHill(days([0, 10, 20]), 900, 400);
        const [zero, ten, twenty] = points.map((p) => p.y);
        expect(zero - ten).toBeCloseTo(ten - twenty);
        expect(zero).toBeGreaterThan(twenty);
    });

    it("lies flat at the bottom when nothing was sold", () => {
        const { points } = layoutHill(days([0, 0, 0]), 900, 400);
        expect(new Set(points.map((p) => p.y)).size).toBe(1);
        expect(points[0].y).toBeGreaterThan(300);
    });

    it("puts a dip's words inside the hill and a top's above the line", () => {
        const { points } = layoutHill(days([5, 20, 4, 18]), 900, 400);
        expect(points.map((p) => p.above)).toEqual([false, true, false, true]);
    });

    it("names every day of a week, and only what fits of a full day of hours", () => {
        const week = layoutHill(days([5, 20, 4, 18, 9, 30, 12]), 900, 400);
        expect(week.points.every((p) => p.named)).toBe(true);
        const hours = layoutHill(days(Array.from({ length: 24 }, (_, i) => (i * 7) % 13)), 700, 300, [5]);
        const named = hours.points.filter((p) => p.named);
        expect(named.length).toBeGreaterThan(3);
        expect(named.length).toBeLessThan(24);
        expect(hours.points[5].named).toBe(true);
    });

    it("keeps words inside the box at both ends", () => {
        const { points } = layoutHill([{ label: "الخميس الماضي", value: 1_250_000 }, { label: "اليوم", value: 900_000 }], 360, 260);
        expect(points[0].textX).toBeGreaterThan(points[0].x);
        expect(points[1].textX).toBeLessThan(360);
    });

    it("never lets the ridge run through a number, except under the point that was asked for", () => {
        // Low, then a steep climb beside it: the low point's words would stand on the climb.
        const month = [0, 60, 75, 40, 140, 83, 185, 70, 38, 130, 60, 170, 87, 215, 70, 105, 110, 121, 150, 140, 150, 177, 135, 120, 115, 200, 160, 245, 75, 251]
            .map((value, i) => ({ label: `${i + 1}/12`, value, text: `${value}.5K` }));
        const { points } = layoutHill(month, 523, 250, [29]);
        const on = points.filter((p) => p.named);
        expect(on.length).toBeGreaterThan(4);
        expect(points[29].named).toBe(true);
        // 200 stands right under the climb to 245, 75 beside the one to 140.
        expect(points[25].named && points[25].above).toBe(false);
        expect(points[2].named && points[2].above).toBe(false);
        expect(layoutHill(month, 523, 250, [25]).points[25].named).toBe(true);
    });

    it("draws nothing for no points and one dot for one", () => {
        expect(layoutHill([], 900, 400)).toMatchObject({ points: [], line: "", hill: "" });
        expect(layoutHill(days([7]), 900, 400).points).toHaveLength(1);
    });

    it("puts each point in the middle of its place, with room for the points still to come", () => {
        expect(layoutHill(days([5, 20, 4]), 700, 300, [], { places: 7 }).points.map((p) => p.x)).toEqual([50, 150, 250]);
    });
});
