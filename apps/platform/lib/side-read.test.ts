import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const H = vi.hoisted(() => ({ fetch: vi.fn<(url: string) => Promise<Response>>() }));
vi.mock("@/lib/authed-fetch", async () => ({
    authedFetch: H.fetch,
    readApiJson: (res: Response) => res.json(),
}));

import { JOIN_MS, sideRead } from "./side-read";

const answer = (tenantId: string, answers: Record<string, unknown>) => new Response(JSON.stringify({ tenantId, answers }));

beforeEach(() => {
    vi.useFakeTimers();
    H.fetch.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("sideRead", () => {
    it("sends reads asked for in the same moment as one request, each name once", async () => {
        H.fetch.mockResolvedValue(answer("t1", { hasOrders: { ok: true, data: true }, blacklist: { ok: true, data: [] } }));
        const all = Promise.all([sideRead("hasOrders", "t1"), sideRead("blacklist", "t1"), sideRead("hasOrders", "t1")]);
        await vi.advanceTimersByTimeAsync(JOIN_MS);
        expect(await all).toEqual([true, [], true]);
        expect(H.fetch.mock.calls).toEqual([["/api/reads?names=blacklist,hasOrders"]]);
    });

    it("starts a new request once the first has left", async () => {
        H.fetch.mockImplementation(async () => answer("t1", { hasOrders: { ok: true, data: true } }));
        const first = sideRead("hasOrders", "t1");
        await vi.advanceTimersByTimeAsync(JOIN_MS);
        const second = sideRead("hasOrders", "t1");
        await vi.advanceTimersByTimeAsync(JOIN_MS);
        await Promise.all([first, second]);
        expect(H.fetch).toHaveBeenCalledTimes(2);
    });

    it("fails only the read that failed", async () => {
        H.fetch.mockResolvedValue(answer("t1", { hasOrders: { ok: true, data: false }, blacklist: { ok: false, error: "timeout" } }));
        const all = Promise.allSettled([sideRead("hasOrders", "t1"), sideRead("blacklist", "t1")]);
        await vi.advanceTimersByTimeAsync(JOIN_MS);
        const [ok, failed] = await all;
        expect(ok).toEqual({ status: "fulfilled", value: false });
        expect(failed.status).toBe("rejected");
    });

    it("refuses rows of another shop than the one asked for", async () => {
        H.fetch.mockResolvedValue(answer("t2", { hasOrders: { ok: true, data: true } }));
        const all = Promise.allSettled([sideRead("hasOrders", "t1")]);
        await vi.advanceTimersByTimeAsync(JOIN_MS);
        expect((await all)[0]).toMatchObject({ status: "rejected", reason: new Error("Side reads answered for another shop") });
    });
});
