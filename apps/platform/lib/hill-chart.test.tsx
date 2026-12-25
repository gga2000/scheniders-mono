// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HillChart } from "../../../packages/ui/src/hill-chart";
import { layoutHill, type HillPoint } from "../../../packages/ui/src/hill-layout";

const BOX = { width: 620, height: 300 };
const week = (...values: number[]): HillPoint[] => values.map((value, i) => ({ label: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"][i], value }));

let frames: FrameRequestCallback[] = [];
const play = (now: number) => act(() => frames.splice(0).forEach((f) => f(now)));

beforeEach(() => {
    frames = [];
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames[id - 1] = () => {}; });
    vi.stubGlobal("ResizeObserver", class {
        constructor(private tell: (entries: { contentRect: typeof BOX }[]) => void) {}
        observe = () => this.tell([{ contentRect: BOX }]);
        disconnect = () => undefined;
    });
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

/** The words of a day: how high they stand, and whether they show. */
const words = (day: string) => {
    const label = screen.getByText(day);
    return { y: Number(label.getAttribute("y")), shown: label.parentElement?.style.opacity !== "0" };
};

describe("HillChart: newer numbers", () => {
    const quiet = week(5, 7, 6, 8, 5, 9, 8);
    const busy = week(5, 7, 6, 8, 5, 9, 14);

    it("ride with their point, and a word that has to change sides waits until the hill rests", () => {
        // An order came in: today passes yesterday, whose words have to move into the hill.
        const [was, will] = [quiet, busy].map((points) => layoutHill(points, BOX.width, BOX.height).points);
        expect([was[3].above, will[3].above]).toEqual([true, true]);
        expect([was[5].above, will[5].above]).toEqual([true, false]);
        expect(will[3].y).toBeGreaterThan(was[3].y + 10);

        const { rerender } = render(<HillChart points={quiet} label="Orders in the last 7 days" />);
        const start = words("Tue");
        rerender(<HillChart points={busy} label="Orders in the last 7 days" />);
        expect(words("Tue")).toEqual(start);
        expect(words("Thu").shown).toBe(false);
        play(1000);
        play(1300);
        const midway = words("Tue");
        expect(midway.shown).toBe(true);
        expect(midway.y).toBeGreaterThan(start.y);
        play(3000);
        expect(words("Tue").y).toBeCloseTo(start.y + will[3].y - was[3].y);
        expect(words("Thu").shown).toBe(true);
    });

    it("another question hides every word until the hill rests on its answer", () => {
        const { rerender } = render(<HillChart points={quiet} label="Orders in the last 7 days" />);
        rerender(<HillChart points={busy} label="Sales in the last 7 days" />);
        play(1000);
        play(1300);
        expect(words("Tue").shown).toBe(false);
        play(3000);
        expect(words("Tue").shown).toBe(true);
    });
});
