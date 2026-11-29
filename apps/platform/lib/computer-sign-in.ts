// =====================================================================
// Sign in on a computer by scanning a code with the phone
// =====================================================================
// The computer's sign-in page asks for a request and shows its id as a QR
// code. A signed-in phone scans it and says yes; the computer, which kept a
// secret the server only knows the hash of, then receives a session for the
// person on the phone, once. Table: public.computer_sign_ins (service role
// only). Routes: app/api/auth/computer-sign-in/*.
//
// The computer also shows a 2-digit number and the phone must pick it from
// three, so a code sent by link cannot be approved blind (security audit
// A-02); the phone page always says which browser asked and from where, and
// the shop's owner gets a WhatsApp notice after every computer sign-in
// (lib/computer-sign-in-notice.ts).
// =====================================================================

import { governorateLabel } from "@scheniders/shared/governorates";

/** How long a code may be scanned. The page asks for a fresh one after. */
export const SIGN_IN_CODE_LIFE_MS = 3 * 60 * 1000;

/**
 * The phone may answer a code until this long before it runs out. The page
 * swaps its code just before the end, so any yes the server takes reaches a
 * page still asking about that code.
 */
export const SIGN_IN_ANSWER_MARGIN_MS = 15 * 1000;

/** How long after the phone's yes the computer may still collect its session. */
export const SIGN_IN_COLLECT_MS = 2 * 60 * 1000;

/**
 * Number match (security audit A-02): the computer shows a 2-digit number and
 * the phone must pick it from this many choices. A code someone sent by link
 * has no screen in front of the person, so they cannot know which one to
 * pick, and a wrong pick closes the code for good.
 */
export const SIGN_IN_NUMBER_MIN = 10;
export const SIGN_IN_NUMBER_MAX = 99;
export const SIGN_IN_CHOICE_COUNT = 3;

/** Why a code was closed from the phone: «مو آني», or a number that was not the computer's. */
export type ComputerSignInDecline = "no" | "wrong_number";

export type ComputerSignInState = "waiting" | "approved" | "declined" | "expired" | "used";

export interface ComputerSignInTimes {
    expires_at: string;
    approved_at: string | null;
    declined_at: string | null;
    used_at: string | null;
}

export function computerSignInState(row: ComputerSignInTimes, now: number = Date.now()): ComputerSignInState {
    if (row.used_at) return "used";
    if (row.declined_at) return "declined";
    if (row.approved_at) return now - Date.parse(row.approved_at) <= SIGN_IN_COLLECT_MS ? "approved" : "expired";
    return now < Date.parse(row.expires_at) ? "waiting" : "expired";
}

/** The page the code opens on the phone. */
export function computerSignInPath(id: string): string {
    return `/pair/${id}`;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PAIR_PATH = new RegExp(`^/pair/(${UUID})/?$`, "i");

/**
 * The request id in a scanned code, or null for any other code. Only the id
 * is taken: the phone opens its own /pair page, wherever the code came from,
 * and asks the person before anything happens.
 */
export function computerSignInIdFromScan(text: string): string | null {
    let url: URL;
    try {
        url = new URL(text.trim());
    } catch {
        return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const match = PAIR_PATH.exec(url.pathname);
    return match ? match[1].toLowerCase() : null;
}

export interface DeviceDescription {
    browser: string;
    os: string;
}

/**
 * "Chrome" and "Windows" from a user agent, for the phone to show which
 * computer it is about to open. Unknown parts are empty. An iPad in desktop
 * mode says Macintosh; `touch` (the page's own maxTouchPoints) tells it apart.
 */
export function describeDevice(userAgent: string, touch = false): DeviceDescription {
    const ua = userAgent;
    let browser = "";
    if (/Edg(e|A|iOS)?\//.test(ua)) browser = "Edge";
    else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
    else if (/SamsungBrowser\//.test(ua)) browser = "Samsung Internet";
    else if (/Firefox\/|FxiOS\//.test(ua)) browser = "Firefox";
    else if (/Chrome\/|CriOS\/|Chromium\//.test(ua)) browser = "Chrome";
    else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = "Safari";

    let os = "";
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) os = "iPad";
    else if (/iPhone|iPod/.test(ua)) os = "iPhone";
    else if (/Android/.test(ua)) os = "Android";
    else if (/CrOS/.test(ua)) os = "ChromeOS";
    else if (/Windows/.test(ua)) os = "Windows";
    else if (/Macintosh|Mac OS X/.test(ua)) os = "Mac";
    else if (/Linux/.test(ua)) os = "Linux";

    return { browser, os };
}

const CITY_MAX = 80;
/** Letters (any script), then letters, digits, spaces and the punctuation place names use. */
const CITY_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'’()-]*$/u;

/**
 * The city Vercel's edge put in x-vercel-ip-city ("Baghdad"), which it sends
 * URL-encoded ("S%C3%A3o%20Paulo"). Null when there is none or it does not
 * read as a place name, so nothing odd reaches the phone or the notice.
 */
export function cityFromHeader(raw: string | null): string | null {
    if (!raw) return null;
    let decoded: string;
    try {
        decoded = decodeURIComponent(raw);
    } catch (error) {
        // A broken %-sequence is a header with no readable city, not a failure.
        if (error instanceof URIError) return null;
        throw error;
    }
    const city = decoded.trim().replace(/\s+/g, " ");
    return city.length <= CITY_MAX && CITY_PATTERN.test(city) ? city : null;
}

/**
 * Where the computer asked from, in the reader's language: the city (an Iraqi
 * one in Arabic for Arabic), with the country when that is not Iraq, or the
 * country alone. Null when neither is known.
 */
export function describePlace(city: string | null, country: string | null, language: string): string | null {
    const countryName = country ? (new Intl.DisplayNames([language], { type: "region" }).of(country) ?? country) : null;
    if (!city) return countryName;
    const cityName = governorateLabel(city, language);
    if (!countryName || country === "IQ") return cityName;
    return `${cityName}${language === "ar" ? "، " : ", "}${countryName}`;
}

/** A phone, as opposed to a tablet or computer: its shorter screen side is under 600 CSS px. */
export const PHONE_SHORT_SIDE_PX = 600;

export function isPhoneScreen(width: number, height: number): boolean {
    return Math.min(width, height) < PHONE_SHORT_SIDE_PX;
}
