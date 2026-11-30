/**
 * Whether a password is in the public lists of leaked passwords, the same
 * lists Supabase Auth checks on sign-up and on a password change (it refuses
 * one with `weak_password` and the reason "pwned"). Asked while the owner types,
 * so they hear it before pressing the button, not after.
 *
 * Only the first 5 characters of the password's SHA-1 leave the browser
 * (Have I Been Pwned's k-anonymity range API); the list that comes back is
 * matched here. Padding hides how many entries the range really has.
 */
const RANGE_URL = "https://api.pwnedpasswords.com/range/";

async function sha1Hex(text: string): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
}

/** True when `suffix` is in a range answer ("SUFFIX:COUNT" lines); padding lines carry a count of 0. */
export function rangeHasSuffix(range: string, suffix: string): boolean {
    for (const line of range.split("\n")) {
        const [lineSuffix, count] = line.trim().split(":");
        if (lineSuffix === suffix && Number(count) > 0) return true;
    }
    return false;
}

/** True or false; null when the list could not be reached (Supabase still checks on its own). */
export async function passwordIsLeaked(password: string, signal?: AbortSignal): Promise<boolean | null> {
    const hash = await sha1Hex(password);
    try {
        const res = await fetch(`${RANGE_URL}${hash.slice(0, 5)}`, { headers: { "Add-Padding": "true" }, signal });
        if (!res.ok) return null;
        return rangeHasSuffix(await res.text(), hash.slice(5));
    } catch {
        // Offline, blocked or aborted: unknown, and the server's own check decides.
        return null;
    }
}

/** Letters and digits that cannot be misread: no 0/O, 1/l/I. */
const LOWER = "abcdefghjkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SUGGESTION_ALPHABET = LOWER + UPPER + DIGITS;
const GROUPS = 4;
const GROUP_LENGTH = 4;

/** A uniform whole number in [0, n), from the browser's (or Node's) cryptographic random source. */
export function cryptoRandomBelow(n: number): number {
    // The top of the 32-bit range that is a whole multiple of n: values above it would favour small results.
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    const value = new Uint32Array(1);
    for (;;) {
        crypto.getRandomValues(value);
        if (value[0] < limit) return value[0] % n;
    }
}

/**
 * The one-tap way out the leak note offers: a new random password such as
 * Kp7q-2mZx-9rTa-B4wn (about 90 bits), never a variation of the leaked one.
 * Adding something to a leaked password (the shop's public address, a year)
 * is the first thing a guesser tries (audit A-07, 29 Nov 2026). It always
 * holds both cases and a digit, so the strength meter calls it strong.
 */
export function strongPasswordSuggestion(randomBelow: (n: number) => number = cryptoRandomBelow): string {
    for (;;) {
        const groups = Array.from({ length: GROUPS }, () =>
            Array.from({ length: GROUP_LENGTH }, () => SUGGESTION_ALPHABET[randomBelow(SUGGESTION_ALPHABET.length)]).join(""),
        );
        const suggestion = groups.join("-");
        if (/[a-z]/.test(suggestion) && /[A-Z]/.test(suggestion) && /\d/.test(suggestion)) return suggestion;
    }
}
