// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SaveMark, savesOf } from "./save-mark";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});
const ticked = () => document.querySelector("[data-just-saved]") !== null;

it("ticks only after a save that went through, and only for a moment", () => {
    const { rerender } = render(<SaveMark saving={false} saves={7} />);
    expect(ticked()).toBe(false);
    rerender(<SaveMark saving saves={0} />);
    rerender(<SaveMark saving={false} saves={0} />);
    expect(ticked()).toBe(false);
    rerender(<SaveMark saving saves={0} />);
    rerender(<SaveMark saving={false} saves={8} />);
    expect(ticked()).toBe(true);
    act(() => vi.advanceTimersByTime(1_700));
    expect(ticked()).toBe(false);
});

it("a mutation counts once it succeeded", () => {
    expect(savesOf({ isSuccess: false, submittedAt: 5 })).toBe(0);
    expect(savesOf({ isSuccess: true, submittedAt: 5 })).toBe(5);
});
