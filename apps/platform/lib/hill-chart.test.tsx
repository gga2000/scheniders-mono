// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

describe("HillChart: the rider", () => {
    const points = week(5, 7, 6, 8, 5, 9, 8);
    const spots = layoutHill(points, BOX.width, BOX.height).points;
    const rider = () => screen.queryByTestId("hill-rider")?.querySelector("circle");

    it("rides to the day under the mouse, tells the page which, and goes when the mouse does", () => {
        // jsdom measures no paths: a level line as long as the box.
        Object.assign(SVGElement.prototype, { getTotalLength: () => BOX.width, getPointAtLength: (x: number) => ({ x, y: 50 }) });
        const onPoint = vi.fn();
        render(<HillChart points={points} label="Sales" onPoint={onPoint} />);
        const chart = screen.getByRole("img").parentElement as HTMLElement;
        const lookAt = (day: number) => fireEvent.pointerMove(chart, { clientX: spots[day].x });
        expect(rider()).toBeUndefined();

        lookAt(1);
        expect(Number(rider()?.getAttribute("cx"))).toBeCloseTo(spots[1].x);
        lookAt(4);
        play(1000);
        play(1100);
        const midway = Number(rider()?.getAttribute("cx"));
        expect(midway).toBeGreaterThan(spots[1].x);
        expect(midway).toBeLessThan(spots[4].x);
        play(2000);
        expect(Number(rider()?.getAttribute("cx"))).toBeCloseTo(spots[4].x);

        fireEvent.pointerLeave(chart);
        expect(rider()).toBeUndefined();
        expect(onPoint.mock.calls.map(([day]) => day)).toEqual([1, 4, null]);
    });
});

describe("the days of a hill, in one row along the bottom", () => {
    const days = (...at: number[]): HillPoint[] => at.map((x, i) => ({ label: `${i + 1}/12`, value: 100 + i, at: x }));

    it("names every day that has the room, the last one always", () => {
        const { points } = layoutHill(days(0.05, 0.3, 0.6, 0.62, 0.92), 620, 300, [], { foot: true });
        expect(points.map((p) => p.footed)).toEqual([true, true, true, false, true]);
    });

    it("keeps a number off the days under it", () => {
        const { points } = layoutHill([{ label: "a", value: 900 }, { label: "b", value: 0 }, { label: "c", value: 900 }], 620, 300, [], { foot: true });
        expect(points[1]).toMatchObject({ above: true });
    });

    it("gives a point without words its day only", () => {
        render(<HillChart points={[{ label: "1/12", value: 5 }, { label: "2/12", value: 9, text: "" }]} label="Debt" foot />);
        expect(screen.getByText("1/12")).toBeTruthy();
        expect(screen.getByText("2/12")).toBeTruthy();
        expect(screen.queryByText("9")).toBeNull();
    });
});

describe("words on the sand sky", () => {
    it("are dark over the ridge, the marked one too, and white inside the hill", () => {
        render(<HillChart points={[{ label: "a", value: 9, text: "nine" }, { label: "b", value: 1, text: "one" }, { label: "c", value: 9, text: "last" }]} label="Debt" tone="sand" highlight={2} foot />);
        expect(screen.getByText("last").getAttribute("fill")).toBe("#1d1715");
        expect(screen.getByText("one").getAttribute("fill")).toBe("#ffffff");
    });
});
