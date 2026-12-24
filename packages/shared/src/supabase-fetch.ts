/**
 * Time limits for requests from our servers to Supabase.
 *
 * Without one, a stalled connection (a 522/504 under load) holds a page,
 * webhook or job open until Vercel kills the function, so a short database
 * slowdown piles up into an outage. The store learned this first; every server
 * client of the three apps now goes through this file.
 */

/** `fetch` that gives up after `timeoutMs`, body included. A caller's own signal still counts. */
export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
}

/**
 * The database ends every API statement after 8 seconds itself, with an error
 * that names the cause, so this only has to catch what never answers. Set it
 * below 8 seconds and it would hide that error; there is no healthy ordinary
 * request it can cut.
 */
export const SUPABASE_SERVER_TIMEOUT_MS = 10_000;

/** Files: a photo, a voice note or a backup takes as long as its size needs. */
export const SUPABASE_STORAGE_TIMEOUT_MS = 60_000;

/**
 * Database functions that carry their own, longer `statement_timeout`, in
 * seconds. The API applies it instead of the 8-second default, so the request
 * has to wait at least that long: `waseet_refresh_all` takes about 68 s.
 * supabase-fetch.test.ts holds this list to the migrations.
 */
export const LONG_RPC_SECONDS: Readonly<Record<string, number>> = {
  admin_delete_shop: 120,
  admin_money_check: 60,
  create_demo_store: 60,
  seed_demo_store: 60,
  waseet_refresh_all: 240,
};

/** Added to a long function's own limit, so the database's error arrives before ours. */
const LONG_RPC_MARGIN_MS = 5_000;

/** How long one request to Supabase may take, by what it asks for. */
export function supabaseTimeoutMs(url: string, defaultMs: number = SUPABASE_SERVER_TIMEOUT_MS): number {
  const { pathname } = new URL(url);
  if (pathname.startsWith("/storage/v1/")) return Math.max(defaultMs, SUPABASE_STORAGE_TIMEOUT_MS);
  const rpc = /^\/rest\/v1\/rpc\/([^/]+)$/.exec(pathname)?.[1];
  const seconds = rpc && Object.hasOwn(LONG_RPC_SECONDS, rpc) ? LONG_RPC_SECONDS[rpc] : undefined;
  return seconds === undefined ? defaultMs : Math.max(defaultMs, seconds * 1000 + LONG_RPC_MARGIN_MS);
}

function urlOf(input: RequestInfo | URL): string {
  return typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
}

/**
 * The `global.fetch` of a server-side Supabase client.
 *
 * A request that runs out of time fails with an AbortError on purpose:
 * postgrest-js re-sends a failed GET up to 3 times unless it was aborted, and
 * four waits of 10 s are longer than most routes may run. A dropped connection
 * is still re-sent.
 */
export function supabaseServerFetch(defaultMs: number = SUPABASE_SERVER_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const timeoutMs = supabaseTimeoutMs(urlOf(input), defaultMs);
    try {
      return await fetchWithTimeout(input, init, timeoutMs);
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new DOMException(`Supabase request timed out after ${timeoutMs / 1000}s`, "AbortError");
      }
      throw error;
    }
  };
}

export class DeadlineError extends Error {
  constructor(ms: number) {
    super(`No answer within ${ms / 1000}s`);
    this.name = "DeadlineError";
  }
}

/**
 * One time limit shared by several steps. Needed on top of the request limit
 * where auth-js retries on its own: it keeps re-sending a failed session
 * refresh for 30 seconds, longer than a middleware may take to answer.
 */
export function createDeadline(ms: number): <T>(work: Promise<T>) => Promise<T> {
  const endsAt = Date.now() + ms;
  return (work) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new DeadlineError(ms)), Math.max(0, endsAt - Date.now()));
      work.then(resolve, reject).finally(() => clearTimeout(timer));
    });
}
