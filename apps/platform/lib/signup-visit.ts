import { reportError } from "@/lib/report-error";
import type { SignupHandover } from "@/lib/signup-handover";

/**
 * This visit to the sign-up page, once its owner gave a WhatsApp number: the
 * number and the shop's answers are saved under one id, so that someone who
 * leaves before the end can be helped (lib/signup-start.ts). Kept for the
 * tab, so that a refresh or the way to Google and back stays one visit.
 */
const KEY = "fermi.signup.visit";

/** What a private window that refuses storage remembers, until the page is left. */
let unstored: string | null = null;

export function resumeSignupVisit(id: string): void {
    unstored = id;
    try {
        sessionStorage.setItem(KEY, id);
    } catch {
        // Kept in memory above.
    }
}

/** Null until a number was saved. */
export function signupVisitId(): string | null {
    try {
        return sessionStorage.getItem(KEY) ?? unstored;
    } catch {
        return unstored;
    }
}

/** The shop is made: the next sign-up from this tab is another visit. */
export function forgetSignupVisit(): void {
    unstored = null;
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Nothing could be kept there either.
    }
}

/** Saves the answers without holding the owner up: the sign-up works the same when it fails. */
export function saveSignupVisit({ name, phone, slug, sells, city }: SignupHandover): void {
    const id = signupVisitId() ?? crypto.randomUUID();
    resumeSignupVisit(id);
    fetch("/api/auth/signup/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, name: name.trim(), phone, slug: slug ?? "", sells, city }),
        // Sent to the end even when they leave the page right after.
        keepalive: true,
    }).catch((error: unknown) => reportError(error, { tags: { feature: "signup-start" } }));
}
