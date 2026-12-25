import { z } from "zod";

/**
 * The "check your email" page, kept for this tab: a refresh used to bring back
 * the empty form, and the new account then looked like somebody else's. The
 * password is never kept, so after a refresh the owner signs in with it.
 */
const KEY = "fermi.signup.waiting";
const KEEP_MS = 24 * 60 * 60_000;

const waitingSchema = z.object({
    email: z.string().min(1),
    phone: z.string().nullable(),
    ticket: z.object({ userId: z.string(), ticket: z.string() }).nullable(),
    shop: z.object({ name: z.string(), slug: z.string() }).nullable(),
    at: z.number(),
});
export type WaitingSignup = Omit<z.infer<typeof waitingSchema>, "at">;

export function keepWaitingSignup(waiting: WaitingSignup): void {
    try {
        sessionStorage.setItem(KEY, JSON.stringify({ ...waiting, at: Date.now() }));
    } catch {
        // Private windows may refuse storage: the page works the same until it is refreshed.
    }
}

export function readWaitingSignup(): WaitingSignup | null {
    try {
        const kept = waitingSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
        return kept.success && Date.now() - kept.data.at < KEEP_MS ? kept.data : null;
    } catch {
        return null;
    }
}

export function forgetWaitingSignup(): void {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Nothing could be kept there either.
    }
}
