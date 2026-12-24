import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DB = "https://x.supabase.co";
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const line = (i: number, body: unknown, status = 200, headers: Record<string, string> = {}) => `${JSON.stringify({ i, status, headers, body: JSON.stringify(body) })}\n`;
const as = (who: string, init: RequestInit = {}): RequestInit => ({ ...init, headers: { Authorization: `Bearer ${who}`, ...init.headers } });

async function fresh() {
    vi.resetModules();
    const { togetherFetch, JOIN_MS } = await import("./together");
    return { db: togetherFetch(DB), own: togetherFetch(""), join: () => vi.advanceTimersByTimeAsync(JOIN_MS) };
}
const sentReads = (call: number) => JSON.parse(String(network.mock.calls[call][1].body)).reads as { path: string; method: string; headers: Record<string, string> }[];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    network.mockReset();
    vi.stubGlobal("fetch", network);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("togetherFetch", () => {
    it("sends the reads of one moment as one request and hands each its own answer", async () => {
        const { db, own, join } = await fresh();
        network.mockResolvedValue(new Response(line(1, ["b"], 206, { "content-range": "0-0/9" }) + line(0, ["a"]) + line(2, { connected: true })));
        const all = Promise.all([
            db(`${DB}/rest/v1/orders?select=id`, as("t", { headers: { Range: "0-9" } })),
            db(`${DB}/rest/v1/products?select=id`, as("t")),
            own("/api/prime/connection", as("t")),
        ]);
        await join();
        const [a, b, c] = await all;
        expect(network).toHaveBeenCalledTimes(1);
        expect(network.mock.calls[0][0]).toBe("/api/together");
        expect(sentReads(0).map((r) => r.path)).toEqual(["/rest/v1/orders?select=id", "/rest/v1/products?select=id", "/api/prime/connection"]);
        expect(sentReads(0)[0].headers).toEqual({ range: "0-9" });
        expect([await a.json(), await b.json(), await c.json()]).toEqual([["a"], ["b"], { connected: true }]);
        expect([b.status, b.headers.get("content-range")]).toEqual([206, "0-0/9"]);
    });

    it("never carries a write or sign-in", async () => {
        const { db, join } = await fresh();
        network.mockImplementation(async () => new Response("[]"));
        const all = Promise.all([
            db(`${DB}/rest/v1/orders`, as("t", { method: "POST", body: "{}" })),
            db(`${DB}/rest/v1/orders?id=eq.1`, as("t", { method: "PATCH", body: "{}" })),
            db(`${DB}/rest/v1/rpc/till_create_sale`, as("t", { method: "POST", body: "{}" })),
            db(`${DB}/auth/v1/user`, as("t")),
        ]);
        await join();
        await all;
        expect(network.mock.calls.map(([url]) => url)).not.toContain("/api/together");
        expect(network).toHaveBeenCalledTimes(4);
    });

    it("carries a lone database read the first time and lets it go direct when it repeats; our own go direct", async () => {
        const { db, own, join } = await fresh();
        network.mockImplementation(async (url) => new Response(url === "/api/together" ? line(0, []) : "[]"));
        for (const ask of [() => db(`${DB}/rest/v1/orders?poll`, as("t")), () => db(`${DB}/rest/v1/orders?poll`, as("t")), () => own("/api/support?part=badge", as("t"))]) {
            const one = ask();
            await join();
            await one;
        }
        expect(network.mock.calls.map(([url]) => url)).toEqual(["/api/together", `${DB}/rest/v1/orders?poll`, "/api/support?part=badge"]);
    });

    it("waits while reads keep joining, but never past the limit", async () => {
        const { db } = await fresh();
        network.mockImplementation(async (_url, init) => new Response(JSON.parse(String(init.body)).reads.map((_: unknown, i: number) => line(i, [])).join("")));
        const all: Promise<Response>[] = [];
        for (let n = 0; n < 6; n++) {
            all.push(db(`${DB}/rest/v1/orders?n=${n}`, as("t")));
            await vi.advanceTimersByTimeAsync(10);
        }
        await vi.advanceTimersByTimeAsync(20);
        await Promise.all(all);
        expect(network.mock.calls.map((_, call) => sentReads(call).length)).toEqual([5, 1]);
    });

    it("keeps two people's reads apart", async () => {
        const { db, join } = await fresh();
        network.mockImplementation(async () => new Response(line(0, []) + line(1, [])));
        const all = Promise.all(["one", "one", "two", "two"].map((who, n) => db(`${DB}/rest/v1/orders?n=${n}`, as(who))));
        await join();
        await all;
        expect(network.mock.calls.map(([, init]) => new Headers(init.headers).get("Authorization"))).toEqual(["Bearer one", "Bearer two"]);
    });

    it("asks directly, now and later, when our server will not carry reads", async () => {
        const { db, join } = await fresh();
        network.mockImplementation(async (url) => (url === "/api/together" ? new Response("no", { status: 403 }) : new Response("[1]")));
        const all = Promise.all([db(`${DB}/rest/v1/orders`, as("t")), db(`${DB}/rest/v1/products`, as("t"))]);
        await join();
        expect(await Promise.all((await all).map((r) => r.json()))).toEqual([[1], [1]]);
        const later = db(`${DB}/rest/v1/orders`, as("t"));
        await join();
        await later;
        expect(network.mock.calls.filter(([url]) => url === "/api/together")).toHaveLength(1);
    });

    it("an answer cut short fails only the reads that were missing", async () => {
        const { db, join } = await fresh();
        network.mockResolvedValue(new Response(line(0, ["a"]) + '{"i":1,"sta'));
        const all = Promise.allSettled([db(`${DB}/rest/v1/orders`, as("t")), db(`${DB}/rest/v1/products`, as("t"))]);
        await join();
        expect((await all).map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    });

    it("a cancelled read stops at once, and the request stops when nobody waits any more", async () => {
        const { db, join } = await fresh();
        network.mockImplementation((_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason))));
        const [one, two] = [new AbortController(), new AbortController()];
        const all = Promise.allSettled([db(`${DB}/rest/v1/orders`, as("t", { signal: one.signal })), db(`${DB}/rest/v1/products`, as("t", { signal: two.signal }))]);
        await join();
        one.abort();
        expect(network.mock.calls[0][1].signal?.aborted).toBe(false);
        two.abort();
        expect(network.mock.calls[0][1].signal?.aborted).toBe(true);
        expect((await all).map((r) => r.status)).toEqual(["rejected", "rejected"]);
    });
});
