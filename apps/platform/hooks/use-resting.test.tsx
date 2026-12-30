import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useResting } from "./use-resting";

describe("a value that is saved when it rests", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("shows every step and saves only the last one", async () => {
        const save = vi.fn(() => Promise.resolve());
        const { result, rerender } = renderHook(({ saved }) => useResting(saved, save), { initialProps: { saved: 1 } });
        for (const value of [2, 3, 4]) act(() => result.current[1](value));
        expect(result.current[0]).toBe(4);
        expect(save).not.toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(700));
        expect(save.mock.calls).toEqual([[4]]);
        rerender({ saved: 4 });
        expect(result.current[0]).toBe(4);
    });

    it("goes back to the saved value when the save was refused", async () => {
        const { result } = renderHook(() => useResting(1, () => Promise.resolve(null)));
        act(() => result.current[1](9));
        await act(() => vi.advanceTimersByTimeAsync(700));
        expect(result.current[0]).toBe(1);
    });

    it("does not lose a change made while another is being saved, or just before leaving", async () => {
        let done = () => {};
        const save = vi.fn((value: number) => (value === 2 ? new Promise<void>((resolve) => { done = resolve; }) : Promise.resolve()));
        const { result, unmount } = renderHook(() => useResting<number>(1, save));
        act(() => result.current[1](2));
        await act(() => vi.advanceTimersByTimeAsync(700));
        act(() => result.current[1](3));
        unmount();
        await act(async () => { done(); await vi.advanceTimersByTimeAsync(0); });
        expect(save.mock.calls).toEqual([[2], [3]]);
    });
});
