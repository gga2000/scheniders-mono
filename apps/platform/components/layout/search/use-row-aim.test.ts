// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { AIM_REST_MS, headsInto, useRowAim } from "./use-row-aim";

/** The preview: right of the list, as tall as it. */
const SIDE = { left: 600, top: 100, bottom: 600 };

describe("headsInto", () => {
    it("is true on the way to the side, at any height of it", () => {
        expect(headsInto({ x: 300, y: 150 }, { x: 320, y: 166 }, SIDE)).toBe(true);
        expect(headsInto({ x: 300, y: 300 }, { x: 330, y: 300 }, SIDE)).toBe(true);
    });

    it("is false when walking down or up the list, going back, or passing above or under the side", () => {
        expect(headsInto({ x: 300, y: 150 }, { x: 300, y: 190 }, SIDE)).toBe(false);
        expect(headsInto({ x: 300, y: 150 }, { x: 302, y: 190 }, SIDE)).toBe(false);
        expect(headsInto({ x: 300, y: 150 }, { x: 280, y: 150 }, SIDE)).toBe(false);
        expect(headsInto({ x: 300, y: 500 }, { x: 310, y: 520 }, SIDE)).toBe(false);
    });
});

describe("useRowAim", () => {
    const side = { current: { getBoundingClientRect: () => SIDE } as unknown as HTMLElement };
    const at = (x: number, y: number) => ({ clientX: x, clientY: y });

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("picks at once while the pointer walks the list", () => {
        const { result } = renderHook(() => useRowAim(side));
        const pick = vi.fn();
        result.current.over(at(300, 150), pick);
        result.current.over(at(301, 190), pick);
        result.current.over(at(299, 230), pick);
        expect(pick).toHaveBeenCalledTimes(3);
    });

    it("does not pick the rows crossed on the way to the preview", () => {
        const { result } = renderHook(() => useRowAim(side));
        const first = vi.fn();
        const crossed = vi.fn();
        result.current.over(at(300, 150), first);
        result.current.over(at(340, 185), crossed);
        result.current.forget();
        result.current.over(at(380, 220), crossed);
        result.current.forget();
        result.current.leave();
        vi.advanceTimersByTime(AIM_REST_MS * 2);
        expect(first).toHaveBeenCalledTimes(1);
        expect(crossed).not.toHaveBeenCalled();
    });

    it("picks a row met on the way once the pointer rests on it, small moves included", () => {
        const { result } = renderHook(() => useRowAim(side));
        const row = vi.fn();
        result.current.over(at(300, 150), vi.fn());
        result.current.over(at(340, 185), row);
        result.current.over(at(341, 186), row);
        expect(row).not.toHaveBeenCalled();
        vi.advanceTimersByTime(AIM_REST_MS);
        expect(row).toHaveBeenCalledTimes(1);
    });

    it("starts afresh after the pointer left the list", () => {
        const { result } = renderHook(() => useRowAim(side));
        const pick = vi.fn();
        result.current.over(at(100, 150), vi.fn());
        result.current.leave();
        // Back in from the preview's side: the old place must not read as a move towards it.
        result.current.over(at(560, 300), pick);
        expect(pick).toHaveBeenCalledTimes(1);
    });
});
