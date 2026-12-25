// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

/*
 * public/sw.js decides what opens without internet. It is a plain script, so
 * it runs here in its own context with an in-memory cache.
 */

const SOURCE = readFileSync(resolve(__dirname, "../public/sw.js"), "utf8");
const ORIGIN = "https://app.test";
const PAGE = '<html><script src="/_next/static/a.js"></script></html>';

type FetchEventLike = {
    request: { url: string; mode: string; method: string; headers: Headers; formData?: () => Promise<FormData> };
    respondWith: (answer: Promise<Response>) => void;
    waitUntil: (work: Promise<unknown>) => void;
};

function startWorker(network: (url: string) => Promise<Response>, openPages: string[] = []) {
    const stores = new Map<string, Map<string, Response>>();
    const keyOf = (request: string | { url: string }) =>
        new URL(typeof request === "string" ? request : request.url, ORIGIN).href;
    const open = async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>();
        stores.set(name, store);
        return {
            match: async (request: string) => store.get(keyOf(request))?.clone(),
            put: async (request: string, response: Response) => void store.set(keyOf(request), response),
            add: async (request: string) => {
                const response = await network(keyOf(request));
                if (!response.ok) throw new TypeError("bad response");
                store.set(keyOf(request), response);
            },
            keys: async () => [...store.keys()].map((url) => ({ url })),
            delete: async (request: { url: string }) => store.delete(keyOf(request)),
        };
    };
    const listeners = new Map<string, (event: FetchEventLike) => void>();
    runInNewContext(SOURCE, {
        self: {
            location: { origin: ORIGIN },
            clients: { claim: async () => undefined, matchAll: async () => openPages.map((path) => ({ url: ORIGIN + path })) },
            addEventListener: (type: string, listener: (event: FetchEventLike) => void) => listeners.set(type, listener),
        },
        caches: {
            open,
            keys: async () => [...stores.keys()],
            delete: async (name: string) => stores.delete(name),
            match: async (request: string, options?: { cacheName?: string }) => {
                const names = options?.cacheName ? [options.cacheName] : [...stores.keys()];
                for (const name of names) {
                    const found = stores.get(name)?.get(keyOf(request));
                    if (found) return found.clone();
                }
                return undefined;
            },
        },
        fetch: (request: string | { url: string }) => network(keyOf(request)),
        URL, Response, Date, Promise, Set, Math, setTimeout,
    });

    /** Sends one request through the worker and lets its background work finish. */
    async function answer(path: string, over: Partial<FetchEventLike["request"]> = {}) {
        let reply: Promise<Response> | undefined;
        const work: Promise<unknown>[] = [];
        listeners.get("fetch")?.({
            request: { url: ORIGIN + path, mode: "navigate", method: "GET", headers: new Headers(), ...over },
            respondWith: (response) => { reply = response; },
            waitUntil: (promise) => { work.push(promise); },
        });
        await vi.runAllTimersAsync();
        const response = await reply;
        await vi.runAllTimersAsync();
        await Promise.all(work);
        return response;
    }
    const request = async (path: string, over?: Partial<FetchEventLike["request"]>) => (await answer(path, over))?.text();
    async function activate() {
        const work: Promise<unknown>[] = [];
        listeners.get("activate")?.({
            request: { url: ORIGIN, mode: "", method: "GET", headers: new Headers() },
            respondWith: () => undefined,
            waitUntil: (promise) => { work.push(promise); },
        });
        await vi.runAllTimersAsync();
        await Promise.all(work);
    }
    return { answer, request, open, activate };
}

const page = (body = PAGE) =>
    new Response(body, { headers: { "content-type": "text/html; charset=utf-8", date: new Date().toUTCString() } });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("service worker pages", () => {
    it("opens a visited page offline, whatever its query", async () => {
        let up = true;
        const worker = startWorker(async (url) => (up ? (url.endsWith(".js") ? new Response("js") : page()) : offline()));
        await worker.request("/orders");
        up = false;
        expect(await worker.request("/orders?status=confirmed")).toBe(PAGE);
    });

    it("keeps the page that was already open when it started", async () => {
        let up = true;
        const worker = startWorker(
            async (url) => (up ? (url.endsWith(".js") ? new Response("js") : page()) : offline()),
            ["/orders?status=new"],
        );
        await worker.activate();
        up = false;
        expect(await worker.request("/orders")).toBe(PAGE);
    });

    it("keeps the page of an in-app click too", async () => {
        let up = true;
        const worker = startWorker(async (url) => (up ? (url.endsWith(".js") ? new Response("js") : page()) : offline()));
        await worker.request("/customers?_rsc=x1", { mode: "cors", headers: new Headers({ RSC: "1" }) });
        up = false;
        expect(await worker.request("/customers")).toBe(PAGE);
    });

    it("opens the kept copy when the line hangs", async () => {
        let hang = false;
        const worker = startWorker(async (url) => {
            if (url.endsWith(".js")) return new Response("js");
            if (hang) await new Promise((done) => setTimeout(done, 60_000));
            return page(hang ? `${PAGE}late` : PAGE);
        });
        await worker.request("/orders");
        hang = true;
        expect(await worker.request("/orders")).toBe(PAGE);
    });

    it("leaves the older copy when a new page's files do not arrive", async () => {
        let next = false;
        let up = true;
        const worker = startWorker(async (url) => {
            if (!up || url.endsWith("b.js")) return offline();
            if (url.endsWith(".js")) return new Response("js");
            return page(next ? PAGE.replace("a.js", "b.js") : PAGE);
        });
        await worker.request("/orders");
        next = true;
        await worker.request("/orders");
        up = false;
        expect(await worker.request("/orders")).toBe(PAGE);
    });

    it("never keeps a redirect or an error", async () => {
        let up = true;
        const worker = startWorker(async () => (up ? new Response("no", { status: 500, headers: { "content-type": "text/html" } }) : offline()));
        await (await worker.open("schenider-v4")).put("/offline", new Response("offline page"));
        await worker.request("/orders");
        up = false;
        expect(await worker.request("/orders")).toBe("offline page");
    });

    it("never keeps a page the server fills in, so an old request to approve cannot come back", async () => {
        let up = true;
        const worker = startWorker(async (url) => (up ? (url.endsWith(".js") ? new Response("js") : page()) : offline()));
        await (await worker.open("schenider-v4")).put("/offline", new Response("offline page"));
        await worker.request("/oauth/consent?authorization_id=1");
        await worker.request("/store/edit?_rsc=x1", { mode: "cors", headers: new Headers({ RSC: "1" }) });
        up = false;
        expect(await worker.request("/oauth/consent?authorization_id=2")).toBe("offline page");
        expect(await worker.request("/store/edit")).toBe("offline page");
    });

    it("keeps the returns page apart for each order it opens on", async () => {
        let up = true;
        const worker = startWorker(async (url) => (up ? (url.endsWith(".js") ? new Response("js") : page(`${PAGE}${url}`)) : offline()));
        await (await worker.open("schenider-v4")).put("/offline", new Response("offline page"));
        await worker.request("/returns?order=11");
        up = false;
        expect(await worker.request("/returns?order=11")).toContain("order=11");
        expect(await worker.request("/returns?order=22")).toBe("offline page");
    });

    it("keeps shared photos for the page and never sends them to the server", async () => {
        const asked: string[] = [];
        const worker = startWorker(async (url) => { asked.push(url); return page(); });
        await (await worker.open("fermi-shared-photos")).put("/shared-photos/7", new Response("older share"));
        const form = new FormData();
        form.append("photos", new File(["a"], "a.jpg", { type: "image/jpeg" }));
        form.append("photos", new File(["b"], "b.pdf", { type: "application/pdf" }));
        form.append("photos", new File(["c"], "c.png", { type: "image/png" }));
        const share = { method: "POST", formData: async () => form };
        expect(await worker.answer("/products/photos/share", share)).toMatchObject({ status: 303 });
        await worker.activate();
        const kept = await (await worker.open("fermi-shared-photos")).keys();
        expect(kept.map((r) => new URL(r.url).pathname)).toEqual(["/shared-photos/0", "/shared-photos/1"]);
        expect(asked).toEqual([]);
    });

    it("says so when a share cannot be read", async () => {
        const worker = startWorker(async () => page());
        const answer = await worker.answer("/products/photos/share", { method: "POST", formData: () => Promise.reject(new TypeError("bad form")) });
        expect(answer?.headers.get("location")).toBe("/products/photos?shared=missed");
    });

    it("knows every page whose HTML the server fills in", () => {
        const app = resolve(__dirname, "../app");
        const filled = readdirSync(app, { recursive: true, encoding: "utf8" })
            .filter((file) => {
                if (!file.endsWith("/page.tsx")) return false;
                const code = readFileSync(resolve(app, file), "utf8");
                return !/^\s*["']use client["']/.test(code) && /searchParams|supabase-server|next\/headers/.test(code);
            })
            .map((file) => `/${file.replace(/\([^)]*\)\//g, "").replace(/\/page\.tsx$/, "")}`);
        const listed = [...SOURCE.matchAll(/_PAGES = new Set\(\[(.*?)\]\)/g)].flatMap((set) => [...set[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
        expect(filled.length).toBeGreaterThan(0);
        expect(filled.filter((path) => !listed.includes(path))).toEqual([]);
    });
});
