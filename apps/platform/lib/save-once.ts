import { hashKey } from "@tanstack/react-query";
import { resendUntilAnswered } from "@/lib/connection";

/**
 * Saves that must land once however often they are sent.
 *
 * Every save gets an id of its own, made here. While it has not succeeded,
 * sending the same content again (our own resend, or staff pressing the button
 * a second time after an error) carries the same id, and the database keeps
 * one. A save that succeeded forgets its id, so the same content typed again
 * on purpose is a new one.
 */

interface PendingSave {
    id: string;
    at: number;
}

/** After this long the same content is taken as a new save, not a retry. */
const RETRY_WINDOW_MS = 10 * 60 * 1000;

const pending = new Map<string, PendingSave>();

/** The id `saveOnce(kind, content)` sends with, for keeping the same save on the device (lib/outbox). */
export function saveIdFor(kind: string, content: unknown): string {
    return idFor(hashKey([kind, content]), Date.now());
}

function idFor(key: string, now: number): string {
    const known = pending.get(key);
    if (known && now - known.at < RETRY_WINDOW_MS) return known.id;
    const id = crypto.randomUUID();
    pending.set(key, { id, at: now });
    return id;
}

/**
 * Send `content` as one save of `kind`, again while it gets no answer. `send`
 * gets the save's id. A result that only reports a refusal is not "saved":
 * `saved` says which is which, and the id is then kept for the retry.
 */
export async function saveOnce<T>(
    kind: string,
    content: unknown,
    send: (id: string) => Promise<T>,
    saved: (result: T) => boolean = () => true,
): Promise<T> {
    const key = hashKey([kind, content]);
    const id = idFor(key, Date.now());
    const result = await resendUntilAnswered(() => send(id));
    if (saved(result)) pending.delete(key);
    return result;
}

/** Whether an insert was refused only because the row with this very id is already there: an earlier try landed. */
export function isAlreadySaved(error: { code?: string; message?: string } | null): boolean {
    return error?.code === "23505" && (error.message ?? "").includes("_pkey");
}
