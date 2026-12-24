// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rowChange, useRowShift } from "./use-row-shift";

describe("rowChange", () => {
    it("sees one order arrive, leave or move", () => {
        expect(rowChange(["a", "b"], ["n", "a", "b"])).toEqual({ added: ["n"], removed: 0 });
        expect(rowChange(["a", "b", "c"], ["a", "c"])).toEqual({ added: [], removed: 1 });
        expect(rowChange(["a", "b"], ["b", "a"])).toEqual({ added: [], removed: 0 });
    });

    it("ignores the same list, the first load and another tab", () => {
        expect(rowChange(["a", "b"], ["a", "b"])).toBeNull();
        expect(rowChange([], ["a", "b"])).toBeNull();
        expect(rowChange(["a", "b", "c"], ["x", "y", "z"])).toBeNull();
        expect(rowChange(["a"], ["a", "1", "2", "3", "4", "5", "6"])).toBeNull();
        expect(rowChange(["a"], [])).toBeNull();
    });
});

describe("useRowShift", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("marks the list in the same render as the change, and lets go after the slide", () => {
        const { result, rerender } = renderHook(({ ids }) => useRowShift(ids), { initialProps: { ids: ["a", "b"] } });
        expect(result.current.shifting).toBe(false);
        rerender({ ids: ["n", "a", "b"] });
        expect(result.current).toMatchObject({ shifting: true, added: ["n"] });
        // A refresh with the same orders does not cut the slide short.
        rerender({ ids: ["n", "a", "b"] });
        expect(result.current.shifting).toBe(true);
        act(() => vi.advanceTimersByTime(400));
        expect(result.current).toMatchObject({ shifting: false, added: [] });
    });

    it("stands still for another tab and in the grid", () => {
        const { result, rerender } = renderHook(({ ids, on }) => useRowShift(ids, on), {
            initialProps: { ids: ["a", "b"], on: true },
        });
        rerender({ ids: ["x", "y"], on: true });
        expect(result.current.shifting).toBe(false);
        rerender({ ids: ["x"], on: false });
        expect(result.current.shifting).toBe(false);
    });
});
