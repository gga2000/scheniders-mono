import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * The browser client's 10s fetch timeout. A bare abort() reported only
 * "signal is aborted without reason" (SCHENIDERS-17), the same as a cancel.
 */

const captured = vi.hoisted(() => ({ fetch: undefined as undefined | typeof fetch }));
vi.mock("@supabase/ssr", () => ({
    createBrowserClient: (_url: string, _key: string, options: { global: { fetch: typeof fetch } }) => {
        captured.fetch = options.global.fetch;
        return {};
    },
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" } }));

await import("./supabase");

/** A request that never answers: it settles only when its signal aborts, with the signal's reason, as browsers do. */
function hangingFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
}

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("browser Supabase fetch timeout", () => {
    it("aborts after 10s with a reason that says it timed out, still named AbortError", async () => {
        vi.useFakeTimers();
        vi.stubGlobal("fetch", vi.fn(hangingFetch));
        const request = captured.fetch?.("https://x.supabase.co/rest/v1/orders", { method: "HEAD" });
        const settled = expect(request).rejects.toMatchObject({ name: "AbortError", message: "Supabase request timed out after 10s" });
        await vi.advanceTimersByTimeAsync(10_000);
        await settled;
    });

    it("a caller's own cancel is still passed through", async () => {
        vi.stubGlobal("fetch", vi.fn(hangingFetch));
        const caller = new AbortController();
        const request = captured.fetch?.("https://x.supabase.co/rest/v1/orders", { signal: caller.signal });
        caller.abort();
        await expect(request).rejects.toMatchObject({ name: "AbortError" });
    });
});
