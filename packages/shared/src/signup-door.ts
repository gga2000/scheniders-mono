// =====================================================================
// Where a new shop came from (the admin app's "Where shops come from")
// =====================================================================
// The merchant app keeps the first tagged link a visitor arrived on in a
// cookie (FIRST_TOUCH_COOKIE, written once by its middleware, never
// overwritten), and the signup route turns it into the shop's door:
//   ad      an ad click: a click id, a known ad network, or a paid medium;
//           also a Meta click the usefermi.com landing kept in _fbc
//   link    any other tagged link (utm tags or ?ref=)
//   direct  nothing tagged
// Shops staff bring in are told apart in the database (leads), and shops
// made before 2026-12-16 have no door ("unknown"). The signup form itself
// does not change.
// =====================================================================

import {
    deserializeAdAttribution,
    parseAdUrlParams,
    type AdAttribution,
} from "./ad-attribution";

export { serializeAdAttribution as serializeFirstTouch } from "./ad-attribution";

/** Cookie with the first tagged link a visitor came in on (JSON, URL-encoded). */
export const FIRST_TOUCH_COOKIE = "fermi_first";

/** Kept for 90 days: a visitor who comes back later to sign up still counts. */
export const FIRST_TOUCH_MAX_AGE = 60 * 60 * 24 * 90;

/** Longest ?ref= value kept. */
const MAX_REF = 40;

export type SignupDoor = "ad" | "link" | "direct";

/** Mediums that mean someone paid for the click. */
const PAID_MEDIUM = /(^|[^a-z])(cpc|ppc|paid|ads?|sponsored|display|cpm)([^a-z]|$)/i;

/**
 * The first touch a page address carries, or undefined. Ad tags as the store
 * reads them (parseAdUrlParams); a bare `?ref=` becomes a link with that name.
 */
export function readFirstTouch(params: { get(name: string): string | null }): AdAttribution | undefined {
    const ad = parseAdUrlParams(params);
    if (ad) return ad;
    const ref = (params.get("ref") ?? "").trim().slice(0, MAX_REF);
    return ref ? { channel: "other", source: ref, medium: "ref" } : undefined;
}

/** The first-touch cookie back, or undefined when it is missing or not ours. */
export function readFirstTouchCookie(raw: string | null | undefined): AdAttribution | undefined {
    return deserializeAdAttribution(raw);
}

/**
 * The door a new shop came in by, and a short word for which one (the ad
 * network, or the link's source). `metaClick` is true when the visitor carries
 * Meta's click cookie (_fbc) from the landing page.
 */
export function signupDoor(
    first: AdAttribution | undefined,
    metaClick: boolean,
): { source: SignupDoor; detail: string | null } {
    if (first) {
        const paid = Boolean(first.fbclid || first.ttclid)
            || first.channel !== "other"
            || PAID_MEDIUM.test(first.medium ?? "");
        if (paid) {
            const word = first.channel === "other" ? first.source : first.channel;
            return { source: "ad", detail: clip(word) };
        }
        return { source: "link", detail: clip(first.source) };
    }
    if (metaClick) return { source: "ad", detail: "facebook" };
    return { source: "direct", detail: null };
}

function clip(word: string | undefined): string | null {
    const value = (word ?? "").trim().toLowerCase().slice(0, 80);
    return value || null;
}
