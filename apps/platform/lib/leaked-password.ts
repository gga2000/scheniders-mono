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

/**
 * The one-tap way out the leak note offers: the same password with the shop's
 * address on the end (ahmead11 -> ahmead11lmi), still easy to remember. None
 * when there is no address yet, or the result would pass the length limit.
 */
export function leakedPasswordFix(password: string, shopAddress: string, maxLength: number): string | null {
    const tail = shopAddress.trim().toLowerCase();
    if (tail.length === 0 || password.toLowerCase().endsWith(tail)) return null;
    const fixed = `${password}${tail}`;
    return fixed.length <= maxLength ? fixed : null;
}
