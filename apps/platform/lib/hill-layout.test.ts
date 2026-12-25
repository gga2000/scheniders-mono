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

    describe("on the way to a goal", () => {
        const climb: HillPoint[] = [{ at: 0, value: 0, label: "", text: "" }, { at: 0.25, value: 150, label: "8" }, { at: 0.5, value: 300, label: "16" }];

        it("stops at its last point, with the goal at the end of an even way", () => {
            const { points, pace } = layoutHill(climb, 1200, 200, [2], { goal: 500 });
            expect(points[2].x).toBe(600);
            const { line, hill } = hillPaths(points, 1200, 200, true);
            expect(line).toMatch(/L600,[\d.]+$/);
            expect(hill).toContain("L600,202");
            expect(pace).toMatch(/L1200,44$/);
            // Ahead: the point stands over the even way, which is half climbed here.
            const [, from, to] = pace?.match(/M0,(\d+)L1200,(\d+)/)?.map(Number) ?? [];
            expect(points[2].y).toBeLessThan((from + to) / 2);
        });

        it("marks only the points asked for", () => {
            const { points, dotted } = layoutHill(climb, 1200, 200, [2], { goal: 500 });
            expect(dotted).toBe(false);
            expect(points.map((p) => p.named)).toEqual([false, false, true]);
        });

        it("puts the words over the hill when ahead, and inside it, before its stop, when behind", () => {
            expect(layoutHill(climb, 1200, 200, [2], { goal: 500 }).points[2].above).toBe(true);
            const behind = layoutHill([{ at: 0, value: 0, label: "" }, { at: 0.9, value: 380, label: "behind the line" }], 1200, 200, [1], { goal: 500 }).points[1];
            expect(behind.above).toBe(false);
            expect(behind.textX).toBeLessThan(behind.x - 50);
        });

        it("keeps the words in the box when the goal is reached", () => {
            const done = layoutHill([{ at: 0, value: 0, label: "" }, { at: 0.9, value: 520, label: "ahead" }], 1200, 200, [1], { goal: 500 }).points[1];
            expect(done.above).toBe(false);
        });

        it("keeps the hill's size while goals are compared", () => {
            const y = (goal: number) => layoutHill(climb, 1200, 200, [2], { goal, most: 900 }).points[2].y;
            expect(y(500)).toBe(y(900));
        });
    });

    describe("in a strip too low for words", () => {
        const pill = (width: number, from: number) => layoutHill(days([0, 2, 5, 3]), width, 56, [3], { strip: { from } });

        it("starts where the words over it end, and fills the rest", () => {
            const { points } = pill(365, 200);
            expect(points[0].x).toBe(200);
            expect(points[3].x).toBe(365 - 26);
            // Flat ground under the words: the first point stands as low as the hill goes.
            expect(points[0].y).toBe(Math.max(...points.map((p) => p.y)));
            expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(9);
        });

        it("says nothing on the hill, not even the point asked for", () => {
            const { points, dotted } = pill(365, 200);
            expect(points.some((p) => p.named)).toBe(false);
            expect(dotted).toBe(false);
        });

        it("never runs backwards where the words leave no room", () => {
            const { points } = pill(220, 210);
            expect(points.every((p, i) => i === 0 || p.x >= points[i - 1].x)).toBe(true);
        });
    });
});
