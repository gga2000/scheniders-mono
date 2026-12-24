// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { QUIET_MAX_MS, QUIET_MS, whenPageQuiet } from "@/lib/page-quiet";

let client: QueryClient;
beforeEach(() => {
    vi.useFakeTimers();
    client = new QueryClient();
});
afterEach(() => {
    client.clear();
    vi.useRealTimers();
});

/** A read that settles when the returned function is called. */
function startRead(key: string) {
    let done: (value: string) => void = () => undefined;
    void client.prefetchQuery({ queryKey: [key], queryFn: () => new Promise<string>((resolve) => { done = resolve; }) });
    return () => done("ok");
}

describe("whenPageQuiet", () => {
    it("runs once nothing has been read for the quiet time", async () => {
        const run = vi.fn();
        whenPageQuiet(client, run);
        await vi.advanceTimersByTimeAsync(QUIET_MS - 1);
        expect(run).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(run).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(QUIET_MAX_MS);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("waits for a read, and for one that starts right after it", async () => {
        const run = vi.fn();
        const first = startRead("first");
        whenPageQuiet(client, run);
        await vi.advanceTimersByTimeAsync(QUIET_MS * 3);
        expect(run).not.toHaveBeenCalled();
        first();
        await vi.advanceTimersByTimeAsync(QUIET_MS / 2);
        const second = startRead("second");
        await vi.advanceTimersByTimeAsync(QUIET_MS * 3);
        expect(run).not.toHaveBeenCalled();
        second();
        await vi.advanceTimersByTimeAsync(QUIET_MS + 1);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("does not wait on a stuck read for ever", async () => {
        const run = vi.fn();
        startRead("stuck");
        whenPageQuiet(client, run);
        await vi.advanceTimersByTimeAsync(QUIET_MAX_MS);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("never runs once cancelled", async () => {
        const run = vi.fn();
        whenPageQuiet(client, run)();
        await vi.advanceTimersByTimeAsync(QUIET_MAX_MS * 2);
        expect(run).not.toHaveBeenCalled();
    });
});
