/**
 * Whether the app can reach the server, for screens and saves on a weak line.
 *
 * `navigator.onLine` only knows about the network card: a phone on a router
 * whose internet dropped still says "online". So every Supabase request also
 * reports here how it went (lib/supabase.ts), and two failures in a row count
 * as "cannot reach the server" until one request gets an answer again.
 */

export type ConnectionState = "online" | "unreachable" | "offline";

/** Failures in a row before the line counts as down: a single lost request is common and harmless. */
const FAILURES_TO_UNREACHABLE = 2;
/** How often to look whether the line is back while it is down. */
const PROBE_EVERY_MS = 10_000;

const listeners = new Set<() => void>();
let failures = 0;
let probe: (() => Promise<unknown>) | null = null;
let probeTimer: ReturnType<typeof setInterval> | null = null;
let last: ConnectionState = "online";

function deviceOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function connectionState(): ConnectionState {
    if (deviceOffline()) return "offline";
    return failures >= FAILURES_TO_UNREACHABLE ? "unreachable" : "online";
}

function publish(): void {
    const next = connectionState();
    if (next === "unreachable" && probeTimer === null && probe) {
        // The probe goes through the same fetch as every request, so its own
        // outcome reports itself here; its result is not needed.
        const look = probe;
        probeTimer = setInterval(() => void look(), PROBE_EVERY_MS);
    } else if (next !== "unreachable" && probeTimer !== null) {
        clearInterval(probeTimer);
        probeTimer = null;
    }
    if (next === last) return;
    last = next;
    for (const listener of listeners) listener();
}

/** A request got an answer (any status: the server was reached). */
export function noteServerAnswered(): void {
    failures = 0;
    publish();
}

/** A request got no answer: refused, cut or timed out. Not for one the app cancelled itself. */
export function noteServerUnreachable(): void {
    failures += 1;
    publish();
}

/** The small request that finds out whether the line is back. It must report through the two calls above and never reject. */
export function setConnectionProbe(next: () => Promise<unknown>): void {
    probe = next;
}

if (typeof window !== "undefined") {
    window.addEventListener("online", () => {
        // A new line: what failed on the old one says nothing about it.
        failures = 0;
        publish();
    });
    window.addEventListener("offline", publish);
}

export function subscribeConnection(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Resolves once the server looks reachable, or after `maxMs` whichever comes first. */
export function waitForConnection(maxMs: number): Promise<void> {
    if (connectionState() === "online") return Promise.resolve();
    return new Promise((resolve) => {
        const done = () => {
            clearTimeout(timer);
            unsubscribe();
            resolve();
        };
        const timer = setTimeout(done, maxMs);
        const unsubscribe = subscribeConnection(() => {
            if (connectionState() === "online") done();
        });
    });
}

/**
 * What browsers and our libraries say when a request never got an answer.
 * supabase-js does not throw it but returns it as a plain object whose message
 * starts with the original error's name ("TypeError: Failed to fetch").
 */
const NO_ANSWER_MESSAGE = /failed to fetch|load failed|networkerror|network request failed|network connection was lost|internet connection appears to be offline|fetch failed|request timed out|updateStatus timed out|unexpected response was received from the server/i;

/** Whether `error` means the request got no answer, so it may or may not have reached the server. */
export function isConnectionFailure(error: unknown): boolean {
    if (typeof error !== "object" || error === null) return false;
    const { name, message } = error as { name?: unknown; message?: unknown };
    if (name === "AuthRetryableFetchError" || name === "TimeoutError") return true;
    return typeof message === "string" && NO_ANSWER_MESSAGE.test(message);
}

/** The waits between tries of one save: about 20 s in all, plus the wait for the line to return. */
export const RESEND_WAITS_MS = [1_000, 3_000, 6_000, 10_000] as const;
/** The longest a resend waits for the line before trying anyway. */
export const WAIT_FOR_LINE_MS = 30_000;

/**
 * Run a save, sending it again while it gets no answer. Only for saves that
 * are safe to send twice: guarded by a version, an idempotency key or a
 * client-made id. Any other refusal is thrown at once, and no new try starts
 * once `giveUpAfterMs` has passed.
 */
export async function resendUntilAnswered<T>(
    send: (attempt: number) => Promise<T>,
    { waits = RESEND_WAITS_MS, giveUpAfterMs = Infinity }: { waits?: readonly number[]; giveUpAfterMs?: number } = {},
): Promise<T> {
    const startedAt = Date.now();
    for (let attempt = 0; ; attempt++) {
        try {
            return await send(attempt);
        } catch (error) {
            if (attempt >= waits.length || Date.now() - startedAt > giveUpAfterMs || !isConnectionFailure(error)) throw error;
            await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
            await waitForConnection(WAIT_FOR_LINE_MS);
        }
    }
}
