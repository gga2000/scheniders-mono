// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bentLine, useBend, type Spot } from "../../../packages/ui/src/use-bend";

const line = (n: number, y: number): Spot[] => Array.from({ length: n }, (_, i) => ({ x: (600 * i) / (n - 1), y }));

describe("bentLine", () => {
    it("starts as the old line and ends as the new one", () => {
        const start = bentLine(line(7, 100), line(30, 20), 0);
        expect(start.slice(-7)).toEqual(line(7, 100));
        expect(new Set(start.slice(0, 24).map((p) => p.x))).toEqual(new Set([0]));
        expect(bentLine(line(7, 100), line(30, 20), 1)).toEqual(line(30, 20));
    });

    it("folds the older days into the first point when fewer days are asked for", () => {
        const end = bentLine(line(30, 20), line(7, 100), 1);
        expect(end.slice(-7)).toEqual(line(7, 100));
        expect(end.slice(0, 23).every((p) => p.x === 0 && p.y === 100)).toBe(true);
    });

    it("keeps the days in order all the way", () => {
        for (let t = 0; t <= 1; t += 0.05) {
            const xs = bentLine(line(7, 100), line(30, 20), t).map((p) => p.x);
            expect(xs).toEqual([...xs].sort((a, b) => a - b));
        }
    });

    it("never crumples the days that fold away or unfold: they get flat before they get close", () => {
        const days = Array.from({ length: 30 }, (_, i): Spot => ({ x: (600 * i) / 29, y: i % 2 ? 20 : 180 }));
        const steepest = (spots: Spot[]) =>
            Math.max(...spots.slice(1, 23).map((p, i) => Math.abs(p.y - spots[i].y) / Math.max(p.x - spots[i].x, 1e-9)));
        for (let t = 0.05; t < 0.96; t += 0.05) {
            expect(steepest(bentLine(days, line(7, 100), t))).toBeLessThan(steepest(days) * 1.1);
            expect(steepest(bentLine(line(7, 100), days, t))).toBeLessThan(steepest(days) * 1.1);
        }
    });

    it("bends from today's end first", () => {
        const spots = bentLine(line(7, 100), line(7, 0), 0.3);
        expect(spots[6].y).toBeLessThan(spots[0].y);
    });
});

describe("useBend", () => {
    let calm = false;
    let frames: FrameRequestCallback[] = [];
    const play = (now: number) => act(() => frames.splice(0).forEach((f) => f(now)));

    beforeEach(() => {
        calm = false;
        frames = [];
        vi.stubGlobal("matchMedia", () => ({ matches: calm }));
        vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
        vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames[id - 1] = () => {}; });
    });
    afterEach(() => vi.unstubAllGlobals());

    const chart = (first: Spot[]) => {
        const initialProps: { spots: Spot[]; box: string; asks?: string } = { spots: first, box: "600x200" };
        return renderHook(({ spots, box, asks = "Sales, last days" }) => useBend(spots, box, asks), { initialProps });
    };

    it("shows a new line where it stands, with nothing moving", () => {
        const { result } = chart(line(7, 100));
        expect(result.current).toEqual({ spots: line(7, 100), bending: false, before: null });
        expect(frames).toHaveLength(0);
    });

    it("bends to other points and rests on exactly those", () => {
        const { result, rerender } = chart(line(7, 100));
        rerender({ spots: line(30, 20), box: "600x200" });
        expect(result.current).toMatchObject({ bending: true, before: null });
        expect(result.current.spots[29]).toEqual({ x: 600, y: 100 });
        play(1000);
        play(1300);
        const y = result.current.spots[29].y;
        expect(y).toBeLessThan(100);
        expect(y).toBeGreaterThan(20);
        play(3000);
        expect(result.current).toEqual({ spots: line(30, 20), bending: false, before: null });
    });

    it("holds the points as they were while newer numbers for the same days move them", () => {
        const { result, rerender } = chart(line(7, 100));
        rerender({ spots: line(7, 40), box: "600x200" });
        expect(result.current).toMatchObject({ bending: true, before: line(7, 100) });
        play(1000);
        play(3000);
        expect(result.current).toEqual({ spots: line(7, 40), bending: false, before: null });
    });

    it("holds none for another question, also when newer numbers land on the way to it", () => {
        const { result, rerender } = chart(line(7, 100));
        rerender({ spots: line(7, 70), box: "600x200", asks: "Orders, last days" });
        expect(result.current).toMatchObject({ bending: true, before: null });
        play(1000);
        play(1300);
        rerender({ spots: line(7, 60), box: "600x200", asks: "Orders, last days" });
        expect(result.current).toMatchObject({ bending: true, before: null });
    });

    it("carries on from where it is when it is asked again on the way", () => {
        const { result, rerender } = chart(line(7, 100));
        rerender({ spots: line(7, 0), box: "600x200" });
        play(1000);
        play(1300);
        const midway = result.current.spots.map((p) => p.y);
        rerender({ spots: line(7, 100), box: "600x200" });
        expect(result.current.spots.map((p) => p.y)).toEqual(midway);
    });

    it("stands in place when only the box changed, or when motion is off", () => {
        const { result, rerender } = chart(line(7, 100));
        rerender({ spots: line(7, 50), box: "300x200" });
        expect(result.current).toEqual({ spots: line(7, 50), bending: false, before: null });
        // On the way when the box changes, and back to the first size later: nothing of the bend is left.
        rerender({ spots: line(7, 90), box: "300x200" });
        rerender({ spots: line(7, 60), box: "600x200" });
        rerender({ spots: line(7, 90), box: "300x200" });
        expect(result.current).toEqual({ spots: line(7, 90), bending: false, before: null });
        calm = true;
        rerender({ spots: line(30, 20), box: "300x200" });
        expect(result.current).toEqual({ spots: line(30, 20), bending: false, before: null });
    });
});
