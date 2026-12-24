// @vitest-environment jsdom
// Only the rows near the screen stay on the page once a list is longer than
// `keepAll`; two spacers stand in for the rest, minus the gap the container
// itself puts beside them.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const TOP = 300;
let range: { index: number; start: number; end: number }[] = [];
let total = 0;
vi.mock("@tanstack/react-virtual", () => ({
    useWindowVirtualizer: () => ({ getVirtualItems: () => range, getTotalSize: () => total, measureElement: () => {} }),
}));
vi.mock("@/hooks/use-document-offset-top", () => ({ useDocumentOffsetTop: () => ({ top: TOP, ref: () => {} }) }));

import { useWindowRows } from "./use-window-rows";

const HEIGHT = 100;
const GAP = 12;
const row = (index: number) => ({ index, start: TOP + index * (HEIGHT + GAP), end: TOP + index * (HEIGHT + GAP) + HEIGHT });
const read = (count: number) => renderHook(() => useWindowRows({ count, estimate: HEIGHT, gap: GAP, keepAll: 50 })).result.current;

describe("useWindowRows", () => {
    beforeEach(() => {
        range = [];
        total = 200 * (HEIGHT + GAP) - GAP;
    });

    it("keeps a short list whole", () => {
        expect(read(50)).toMatchObject({ windowed: false, start: 0, end: 50, before: 0, after: 0 });
    });

    it("fills the rows left out so the list keeps its full height", () => {
        range = [row(40), row(41), row(42)];
        const { start, end, before, after } = read(200);
        expect([start, end]).toEqual([40, 43]);
        // spacer + gap + 3 rows with 2 gaps + gap + spacer
        expect(before + GAP + 3 * HEIGHT + 2 * GAP + GAP + after).toBe(total);
    });

    it("has no spacer at either end of the list", () => {
        range = [row(0), row(1)];
        expect(read(200).before).toBe(0);
        range = [row(198), row(199)];
        expect(read(200).after).toBe(0);
    });

    it("holds the full height until the window has been measured", () => {
        expect(read(200)).toMatchObject({ start: 0, end: 0, after: total });
    });
});
