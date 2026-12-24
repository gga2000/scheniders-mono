import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LONG_RPC_SECONDS, createDeadline, supabaseServerFetch, supabaseTimeoutMs } from "./supabase-fetch";

const REST = "https://x.supabase.co/rest/v1";

/** A request that never answers: it settles only when its signal aborts, with the signal's reason. */
function hangingFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("supabaseServerFetch", () => {
  it("ends a request that never answers, as an abort so postgrest-js does not re-send it", async () => {
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
    vi.stubGlobal("fetch", vi.fn(hangingFetch));
    const request = supabaseServerFetch()(`${REST}/orders`);
    limit.abort(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
    await expect(request).rejects.toMatchObject({ name: "AbortError", message: "Supabase request timed out after 10s" });
    expect(timeout).toHaveBeenCalledWith(10_000);
  });

  it("passes the answer, the request and the caller's own cancel through", async () => {
    const answer = new Response("[]");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => answer);
    vi.stubGlobal("fetch", fetchMock);
    expect(await supabaseServerFetch()(`${REST}/orders`, { method: "POST", body: "{}" })).toBe(answer);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST", body: "{}" });

    vi.stubGlobal("fetch", vi.fn(hangingFetch));
    const caller = new AbortController();
    const cancelled = supabaseServerFetch()(`${REST}/orders`, { signal: caller.signal });
    caller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  });

  it("a dropped connection stays the network error it was, so it is re-sent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    await expect(supabaseServerFetch()(`${REST}/orders`)).rejects.toBeInstanceOf(TypeError);
  });
});

const ROOT = join(__dirname, "../../..");

/** The apps' own source files, tests left out. */
function appSources(apps: string[]): { path: string; source: string }[] {
  const out: { path: string; source: string }[] = [];
  const collect = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (["node_modules", ".next", "public", "e2e"].includes(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) collect(path);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        out.push({ path: relative(ROOT, path).split("\\").join("/"), source: readFileSync(path, "utf8") });
      }
    }
  };
  for (const app of apps) collect(join(ROOT, "apps", app));
  return out;
}

it("every file of the merchant and admin apps that builds a server client gives it a time limit", () => {
  const builders = appSources(["platform", "admin"]).filter(({ source }) =>
    /^import \{[^}]*\b(createClient|createServerClient)\b[^}]*\} from ["']@supabase\//m.test(source),
  );
  expect(builders.length).toBeGreaterThan(5);
  expect(builders.filter(({ source }) => !source.includes("fetch: supabaseServerFetch(")).map(({ path }) => path)).toEqual([]);
});

describe("supabaseTimeoutMs", () => {
  it("waits for long work and for files", () => {
    expect(supabaseTimeoutMs(`${REST}/orders?select=*`)).toBe(10_000);
    expect(supabaseTimeoutMs(`${REST}/rpc/create_order_atomic`)).toBe(10_000);
    expect(supabaseTimeoutMs(`${REST}/rpc/waseet_refresh_all`)).toBe(245_000);
    expect(supabaseTimeoutMs(`${REST}/rpc/constructor`)).toBe(10_000);
    expect(supabaseTimeoutMs("https://x.supabase.co/storage/v1/object/vault_backups/a.csv")).toBe(60_000);
    expect(supabaseTimeoutMs(`${REST}/orders`, 30_000)).toBe(30_000);
  });

  /**
   * A function given a longer limit in a migration, called by an app and not
   * listed here, would be cut at 10 seconds while healthy.
   */
  it("lists every long database function the apps call, with the limit its migration gives it", () => {
    const limits = new Map<string, number>();
    const migrations = join(ROOT, "packages/supabase/migrations");
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
      const sql = readFileSync(join(migrations, file), "utf8");
      const statements =
        /CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+(?:"?public"?\.)?"?(\w+)"?\s*\([\s\S]*?\bAS\s+\$|ALTER\s+FUNCTION\s+(?:"?public"?\.)?"?(\w+)"?[^;]*;/gi;
      for (const [text, created, altered] of sql.matchAll(statements)) {
        const seconds = /statement_timeout\s*(?:TO|=)\s*'(\d+)s'/i.exec(text)?.[1];
        const name = created ?? altered;
        if (!name) continue;
        if (seconds) limits.set(name, Number(seconds));
        else if (created) limits.delete(name);
      }
    }
    expect(limits.size).toBeGreaterThan(0);

    const sources = appSources(["platform", "admin", "storefront"]).map(({ source }) => source);
    const called = [...limits].filter(([name]) =>
      sources.some((source) => source.includes(`"${name}"`) || source.includes(`'${name}'`)),
    );
    expect(LONG_RPC_SECONDS).toEqual(Object.fromEntries(called));
  });
});

describe("createDeadline", () => {
  it("gives several steps one limit between them", async () => {
    vi.useFakeTimers();
    const within = createDeadline(8_000);
    const first = within(new Promise<string>((resolve) => setTimeout(() => resolve("keys"), 6_000)));
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await first).toBe("keys");
    const second = expect(within(new Promise(() => {}))).rejects.toMatchObject({ name: "DeadlineError" });
    await vi.advanceTimersByTimeAsync(2_000);
    await second;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("passes a step's own failure on", async () => {
    await expect(createDeadline(8_000)(Promise.reject(new Error("no keys")))).rejects.toThrow("no keys");
  });
});
