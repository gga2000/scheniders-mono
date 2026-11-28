/**
 * Whether a password is in the public lists of leaked passwords (Have I Been
 * Pwned). Such a password is accepted (Ali, 29 Nov: Supabase's own leak check
 * is off) but counted as weak: the owner is told so while typing, and asked
 * for a stronger one a week later (lib/password-reminder.ts).
 *
 * Only the first 5 characters of the password's SHA-1 are sent (the
 * k-anonymity range API); the list that comes back is matched here. Padding
 * hides how many entries the range really has.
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

/** True or false; null when the list could not be reached in time. */
export async function passwordIsLeaked(password: string, signal?: AbortSignal): Promise<boolean | null> {
    const hash = await sha1Hex(password);
    try {
        const res = await fetch(`${RANGE_URL}${hash.slice(0, 5)}`, { headers: { "Add-Padding": "true" }, signal });
        if (!res.ok) return null;
        return rangeHasSuffix(await res.text(), hash.slice(5));
    } catch {
        // Offline, blocked, slow or aborted: unknown, and the password is judged by its strength alone.
        return null;
    }
}
