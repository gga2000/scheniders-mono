import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAK_CHECK_PAUSE_MS, useLeakedPassword } from "./use-leaked-password";

const H = vi.hoisted(() => ({ leaked: new Set<string>(), asked: [] as string[] }));
vi.mock("@/lib/leaked-password", () => ({
    passwordIsLeaked: async (password: string) => {
        H.asked.push(password);
        return H.leaked.has(password);
    },
}));

describe("useLeakedPassword", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        H.leaked = new Set(["ahmead11"]);
        H.asked = [];
    });
    afterEach(() => vi.useRealTimers());

    it("asks once typing pauses, and only for a password long enough to count", async () => {
        const { result, rerender } = renderHook(({ pw }) => useLeakedPassword(pw), { initialProps: { pw: "ahmead1" } });
        await act(async () => vi.advanceTimersByTimeAsync(LEAK_CHECK_PAUSE_MS));
        expect(H.asked).toEqual([]);

        rerender({ pw: "ahmead11" });
        expect(result.current).toBe(false);
        await act(async () => vi.advanceTimersByTimeAsync(LEAK_CHECK_PAUSE_MS));
        expect(H.asked).toEqual(["ahmead11"]);
        expect(result.current).toBe(true);

        // Fixed: the note goes at once, before the next answer.
        rerender({ pw: "ahmead11lmi" });
        expect(result.current).toBe(false);
        await act(async () => vi.advanceTimersByTimeAsync(LEAK_CHECK_PAUSE_MS));
        expect(result.current).toBe(false);
    });

    it("does not ask for every key pressed", async () => {
        const { rerender } = renderHook(({ pw }) => useLeakedPassword(pw), { initialProps: { pw: "ahmead11" } });
        rerender({ pw: "ahmead11l" });
        rerender({ pw: "ahmead11lm" });
        await act(async () => vi.advanceTimersByTimeAsync(LEAK_CHECK_PAUSE_MS));
        expect(H.asked).toEqual(["ahmead11lm"]);
    });
});
