import { describe, expect, it } from "vitest";
import { hillPaths, layoutHill, type HillPoint } from "../../../packages/ui/src/hill-layout";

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

    it("draws nothing for no points and one dot for one", () => {
        expect(layoutHill([], 900, 400).points).toEqual([]);
        expect(hillPaths([], 900, 400)).toEqual({ line: "", hill: "" });
        expect(layoutHill(days([7]), 900, 400).points).toHaveLength(1);
    });

    it("runs the ridge flat to both edges and closes the hill along the bottom", () => {
        const { line, hill } = hillPaths([{ x: 100, y: 50 }, { x: 300, y: 80 }], 400, 200);
        expect(line.startsWith("M0,50")).toBe(true);
        expect(line.endsWith("L400,80")).toBe(true);
        // A little past the box, which is measured in whole pixels, rounded down.
        expect(hill).toBe(`${line}L402,80L402,202L0,202Z`);
    });

    it("puts each point in the middle of its place, with room for the points still to come", () => {
        expect(layoutHill(days([5, 20, 4]), 700, 300, [], { places: 7 }).points.map((p) => p.x)).toEqual([50, 150, 250]);
    });
});
