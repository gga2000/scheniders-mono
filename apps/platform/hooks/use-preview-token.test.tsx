import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePreviewToken } from "./use-preview-token";

const authedFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authed-fetch", () => ({ authedFetch }));

const MINUTE = 60_000;
const pass = (tenant_id: string, token: string) => ({ ok: true, json: async () => ({ data: { tenant_id, token } }) });
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    authedFetch.mockReset();
});

it("renews the pass before the store stops taking it, and again after a failed try", async () => {
    const { result } = renderHook(() => usePreviewToken("shop", "first"));
    await wait(39 * MINUTE);
    expect(authedFetch).not.toHaveBeenCalled();

    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    authedFetch.mockRejectedValueOnce(new Error("offline"));
    await wait(MINUTE);
    expect(result.current).toBe("first");
    authedFetch.mockResolvedValueOnce(pass("shop", "second"));
    await wait(MINUTE);
    expect(result.current).toBe("second");
    await wait(30 * MINUTE);
    expect(authedFetch).toHaveBeenCalledTimes(2);
});

it("leaves the pass alone when the answer is for another shop", async () => {
    authedFetch.mockResolvedValue(pass("other", "theirs"));
    const { result } = renderHook(() => usePreviewToken("shop", "first"));
    await wait(41 * MINUTE);
    expect(result.current).toBe("first");
});
