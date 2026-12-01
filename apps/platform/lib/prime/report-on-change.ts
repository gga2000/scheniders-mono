import * as Sentry from "@sentry/nextjs";

/**
 * A job that fails the same way every 5 minutes must raise one report, not
 * 288 a day per store: the free Sentry quota ran out on 26 Nov this way
 * (prime-sync, one captureException per step per store per run), and every
 * later error, money alarms included, was dropped (security round 4,
 * WJ-R4-01). A failure is reported when its message is new, and again only
 * after a run in which it did not happen.
 */

/** The last message each job step reported on this server instance; cleared when the step works again. */
const lastReported = new Map<string, string>();

/** The stored text of a step's failure is cut to 500 characters, so only the head is compared. */
const HEAD = 200;

/**
 * For a step that runs once per store: it is a repeat when the failure text
 * kept on the store's row from the last run already holds this line. The row
 * is the memory, so it holds across server instances.
 */
export function isRepeatFailure(storedFailure: string | null | undefined, line: string): boolean {
    return Boolean(storedFailure) && String(storedFailure).includes(line.slice(0, HEAD));
}

/** For a step that runs once per run, not per store: reports a message this instance has not reported yet. */
export function reportFailureOnce(key: string, err: unknown, extra: Record<string, unknown>): void {
    const message = err instanceof Error ? err.message : String(err);
    if (lastReported.get(key) === message.slice(0, HEAD)) return;
    lastReported.set(key, message.slice(0, HEAD));
    Sentry.captureException(err, { extra, fingerprint: [key] });
}

/** The step worked: its next failure is news again. */
export function clearFailure(key: string): void {
    lastReported.delete(key);
}
