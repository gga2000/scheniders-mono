import { describe, expect, it } from "vitest";
import { nextSheet, steadyPace, type Sheet } from "./print-out";

/** Every label of a run in turn; the file is here once `hereAfter` of them have come out. */
function printOut(total: number, hereAfter = Infinity): Sheet[] {
    const sheets: Sheet[] = [];
    for (let next = nextSheet(undefined, total, hereAfter === 0); next; next = nextSheet(next, total, sheets.length >= hereAfter)) sheets.push(next);
    return sheets;
}

describe("when each label of a run comes out", () => {
    it("lets a few be read, and lets many flow", () => {
        expect(steadyPace(1)).toBe(steadyPace(9));
        expect(steadyPace(20) * 20).toBe(9000);
        expect(steadyPace(60)).toBeLessThan(steadyPace(20));
        expect(steadyPace(500)).toBe(steadyPace(200));
    });

    it("draws every label, in the file's order, while the file is being made", () => {
        expect(printOut(5).map(({ index }) => index)).toEqual([0, 1, 2, 3, 4]);
        expect(printOut(0)).toEqual([]);
    });

    it("once the file is here the rest rushes out, in ever smaller steps, down to the last label", () => {
        const sheets = printOut(200, 10);
        const rush = sheets.slice(10);
        expect(rush.length).toBeLessThan(12);
        expect(rush.at(-1)?.index).toBe(199);
        const steps = sheets.slice(9).map(({ index }, at, all) => (at === 0 ? Infinity : index - all[at - 1].index));
        expect(steps).toEqual([...steps].sort((a, b) => b - a));
        expect(new Set(rush.map(({ pace }) => pace)).size).toBe(1);
        expect(rush[0].pace).toBeLessThan(steadyPace(200));
    });
});
