/**
 * A visit to Fermi's own site, from usefermi.com to a new shop, counted in PostHog
 * (project "usefermi.com", EU) so we see at which step people stop.
 *
 * usefermi.com is plain files: its half is `apps/storefront/public/landing/visit.js`, which also loads
 * the visit recorder. This is the sign-up page's half. The two meet in one cookie, and the storefront's
 * `landing-visit.test.ts` holds that file to the values below.
 */

/** PostHog's public project key: it can only send events, never read them. */
export const FERMI_VISIT_TOKEN = "phc_tUfWun4tkxFiRQLVApJrSTKRkx7sxZaLpVYgV7gwopJu";
export const FERMI_VISIT_ENDPOINT = "https://eu.i.posthog.com/i/v0/e/";

/** `visitor.visit.last seen in ms`, on every usefermi.com address; or `off` in a browser that is never counted. */
export const FERMI_VISIT_COOKIE = "fermi_visit";
export const FERMI_VISIT_OFF = "off";
/** Half an hour of nothing ends a visit, as PostHog counts it. */
export const FERMI_VISIT_IDLE_MS = 30 * 60 * 1000;
const COOKIE_AGE_S = 60 * 60 * 24 * 180;

/** What the sign-up page sends. Never what was typed: only that a step happened, and which field stopped it. */
export type FermiSignupEvent =
  | { event: "$pageview" }
  | { event: "Sign-up question"; question: string }
  | { event: "Sign-up mistake"; field: string }
  /** Refused with no field to blame: the security check, too many tries, our own fault. */
  | { event: "Sign-up failed"; reason: string }
  | { event: "Shop made" };

export interface FermiVisit {
  visitor: string;
  visit: string;
}

/** A version 7 UUID: its first 48 bits are the time, which PostHog reads as the start of the visit. */
function uuid7(nowMs: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let left = nowMs;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = left % 256;
    left = Math.floor(left / 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** The visit under way in this browser, or a new one; null where the browser is never counted. */
export function currentFermiVisit(cookies: string, nowMs: number): FermiVisit | null {
  const kept = cookies
    .split("; ")
    .find((part) => part.startsWith(`${FERMI_VISIT_COOKIE}=`))
    ?.slice(FERMI_VISIT_COOKIE.length + 1);
  if (kept === FERMI_VISIT_OFF) return null;
  const [, visitor, visit, seen] = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.(\d{13})$/.exec(kept ?? "") ?? [];
  if (visitor === undefined || visit === undefined) return { visitor: uuid7(nowMs), visit: uuid7(nowMs) };
  return { visitor, visit: nowMs - Number(seen) < FERMI_VISIT_IDLE_MS ? visit : uuid7(nowMs) };
}

/** The cookie that carries the visit on to the next page and the next day. */
export function fermiVisitCookie({ visitor, visit }: FermiVisit, nowMs: number): string {
  return `${FERMI_VISIT_COOKIE}=${visitor}.${visit}.${nowMs};path=/;domain=.usefermi.com;max-age=${COOKIE_AGE_S};samesite=lax;secure`;
}

/** One step, as PostHog takes it. `page` must come without its query: the hand-over puts the owner's number and name there. */
export function fermiVisitBody(
  { event, ...details }: FermiSignupEvent,
  { visitor, visit }: FermiVisit,
  page: { origin: string; host: string; path: string; userAgent: string },
  nowMs: number,
): string {
  return JSON.stringify({
    api_key: FERMI_VISIT_TOKEN,
    event,
    distinct_id: visitor,
    timestamp: new Date(nowMs).toISOString(),
    properties: {
      $current_url: `${page.origin}${page.path}`,
      $host: page.host,
      $pathname: page.path,
      $session_id: visit,
      $raw_user_agent: page.userAgent,
      $process_person_profile: false,
      page: "signup",
      ...details,
    },
  });
}
