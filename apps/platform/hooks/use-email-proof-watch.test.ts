// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const takeEmailProof = vi.fn<() => Promise<void>>();
vi.mock("@/lib/confirm-mail-client", () => ({ takeEmailProof: () => takeEmailProof() }));

import { useEmailProofWatch } from "./use-email-proof-watch";

const watch = (on: boolean, soon = false) =>
    renderHook((props: { on: boolean; soon: boolean }) => useEmailProofWatch(props.on, props.soon), { initialProps: { on, soon } });
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const asked = () => takeEmailProof.mock.calls.length;
const look = (state: "visible" | "hidden") => vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);

beforeEach(() => {
    vi.useFakeTimers();
    takeEmailProof.mockResolvedValue(undefined);
    look("visible");
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    takeEmailProof.mockReset();
});

describe("useEmailProofWatch", () => {
    it("asks nothing for an account whose email is confirmed", async () => {
        watch(false);
        await pass(5 * 60_000);
        window.dispatchEvent(new Event("focus"));
        expect(asked()).toBe(0);
    });

    it("asks after a few seconds, then less and less, at least once a minute", async () => {
        watch(true);
        await pass(4_999);
        expect(asked()).toBe(0);
        await pass(1);
        expect(asked()).toBe(1);
        await pass(7_499);
        expect(asked()).toBe(1);
        await pass(1);
        expect(asked()).toBe(2);
        await pass(10 * 60_000);
        const later = asked();
        await pass(60_000);
        expect(asked()).toBe(later + 1);
    });

    it("asks nothing while nobody looks, and at once when they are back", async () => {
        look("hidden");
        watch(true);
        await pass(2 * 60_000);
        expect(asked()).toBe(0);
        look("visible");
        document.dispatchEvent(new Event("visibilitychange"));
        expect(asked()).toBe(1);
    });

    it("starts over when the window that asks for the link opens", async () => {
        const { rerender } = watch(true);
        await pass(3 * 60_000);
        const before = asked();
        rerender({ on: true, soon: true });
        await pass(5_000);
        expect(asked()).toBe(before + 1);
    });

    it("goes on after an answer that failed, and stops once the email is confirmed", async () => {
        takeEmailProof.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { rerender } = watch(true);
        await pass(5_000);
        await pass(7_500);
        expect(asked()).toBe(2);
        rerender({ on: false, soon: false });
        await pass(5 * 60_000);
        expect(asked()).toBe(2);
    });
});
