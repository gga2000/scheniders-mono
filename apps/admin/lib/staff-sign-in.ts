import {
  AuthInvalidJwtError,
  AuthUnknownError,
  isAuthApiError,
  isAuthRetryableFetchError,
  type AuthError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { z } from "zod";
import { isCredentialRejection } from "./admin-auth-error";

/**
 * How long one staff sign-in lasts. Support runs 9 AM to midnight Baghdad
 * (15 hours), so a sign-in at the start of the day lasts the whole day and
 * never ends mid-shift; the next day asks for the password again. Round 13
 * found a staff session refreshed for 158 days on one sign-in, so a lost
 * laptop or browser profile was a staff key with no end.
 */
export const STAFF_SIGN_IN_MAX_MS = 16 * 60 * 60 * 1000;

/** What staff read when their sign-in has reached that age. */
export const SIGN_IN_ENDED = "Your sign-in ended after 16 hours. Sign in again.";

/**
 * What staff read when the console gets a request with no sign-in behind it:
 * they signed out in another tab, or the session was ended. A request after a
 * sign-in that reached its age limit gets SIGN_IN_ENDED instead.
 */
export const SIGNED_OUT = "You are signed out. Sign in again.";

/** What staff read when their login has no active staff row: removed, switched off, or never staff. */
export const NO_CONSOLE_ACCESS = "This login has no access to the staff console.";

/**
 * The answer header on the API's 403 for a login with no console access, from
 * the middleware or a route's guard. A role that only lacks one permission
 * gets a 403 without it and keeps its page. With it, an open page reloads once
 * (adminFetch), and the middleware sends it to /login?error=forbidden, which
 * says why. Round 15: a role removed while a page was open left every read
 * failing as if the console were down.
 */
const NO_ACCESS_HEADER = "x-staff-access";
export const NO_ACCESS_HEADERS: Readonly<Record<string, string>> = { [NO_ACCESS_HEADER]: "none" };

/** The API's answer for a login with no console access (see NO_ACCESS_HEADERS). */
export function isNoConsoleAccess(response: Response): boolean {
  return response.status === 403 && response.headers.get(NO_ACCESS_HEADER) === NO_ACCESS_HEADERS[NO_ACCESS_HEADER];
}

/** A refused sign-in in staff's words, by the auth server's code. */
const SIGN_IN_REFUSED: ReadonlyMap<string, string> = new Map([
  ["invalid_credentials", "Wrong email or password."],
  ["captcha_failed", "The security check ran out before Sign in. Try again."],
  ["over_request_rate_limit", "Too many tries. Wait a few minutes, then try again."],
  ["user_banned", "This login is switched off. Ask a super admin."],
  ["email_not_confirmed", "This login's email is not confirmed yet. Ask a super admin."],
]);

/** The sign-in server broke: nothing staff typed is wrong, and its own log has the cause. */
export const SIGN_IN_SERVER_FAILED = "The sign-in server had a problem. Try again in a minute. If it keeps failing, tell a super admin.";

/**
 * Said under "Wrong email or password." Staff sign in with their Fermi
 * account, so a password changed in the merchant app (a reset there signs
 * every device out, the console too) is the console's password from then on.
 * 3 Dec 2026: the browser filled the old one in, and the console only said
 * "wrong". The words fit any email, so they tell a stranger nothing.
 */
export const WRONG_PASSWORD_HINT = "It is the same password as the Fermi merchant app. Changed it lately? Use the new one, or";

/** Whether the auth server refused the email and password pair itself. */
export function isWrongPassword(error: AuthError): boolean {
  return error.code === "invalid_credentials";
}

/** What staff read when they come back from Google without a sign-in (app/auth/callback). */
export const GOOGLE_SIGN_IN_FAILED = "Google sign-in did not finish. Try again, or sign in with your password.";

/** A refused reset-link request in staff's words, by the auth server's code. */
const RESET_REFUSED: ReadonlyMap<string, string> = new Map([
  ["over_email_send_rate_limit", "A reset link was sent a moment ago. Wait a minute, then ask again."],
  ["captcha_failed", "The security check ran out before Send. Try again."],
  ["over_request_rate_limit", "Too many tries. Wait a few minutes, then try again."],
]);

/** Why a reset link could not be sent, in words staff can act on (as signInRefusedWords). */
export function resetRefusedWords(error: AuthError): string {
  const words = error.code ? RESET_REFUSED.get(error.code) : undefined;
  if (words) return words;
  return serverTrouble(error) ?? `Could not send the link: ${error.message}`;
}

/** The auth server could not be reached, or broke: nothing staff typed is wrong. */
function serverTrouble(error: AuthError): string | null {
  if (isAuthRetryableFetchError(error)) return "Could not reach the sign-in server. Check the connection, then try again.";
  if ((isAuthApiError(error) && error.status >= 500) || error instanceof AuthUnknownError) return SIGN_IN_SERVER_FAILED;
  return null;
}

/**
 * Why a sign-in did not go through, in words staff can act on. The auth
 * server answers in its own terms ("Invalid login credentials", "captcha
 * protection: request disallowed (timeout-or-duplicate)"). A server it could
 * not reach says so. A server that broke (a 500, or an answer that is not the
 * auth server's) says so too: its words, such as "please check server logs",
 * ask staff for what only the auth server's log holds. Any other refusal keeps
 * the server's words, so staff can pass them on.
 */
export function signInRefusedWords(error: AuthError): string {
  const words = error.code ? SIGN_IN_REFUSED.get(error.code) : undefined;
  if (words) return words;
  return serverTrouble(error) ?? `Could not sign in: ${error.message}`;
}

/** The claims the console reads from a staff access token. */
const staffClaims = z.object({
  sub: z.string().min(1),
  /** The auth server's session this token belongs to. */
  session_id: z.string().min(1),
  email: z.string().optional(),
  exp: z.number(),
  /** Each way this session proved who it is, with when (seconds). */
  amr: z.array(z.object({ timestamp: z.number() })).min(1),
});

export interface StaffToken {
  userId: string;
  sessionId: string;
  email: string | null;
  /** When this session first proved who it is (its password sign-in), in ms. */
  signedInAt: number;
}

/**
 * Checks a staff access token once: its signature against the project's
 * published keys (read once and kept, so usually no call to the auth server)
 * and its expiry. Without `token`, the session in the client's cookies.
 * Answers who it is and when the session signed in; null when there is no
 * token, or it is malformed, forged, expired or does not say when it signed
 * in. Throws when the check itself failed (the keys could not be read).
 * The check is local, so a session ended on the auth server still passes
 * until the token expires (an hour at most): the middleware asks the auth
 * server about the browser's session on every request, and holds the API's
 * token to that same session.
 */
export async function verifyStaffToken(
  auth: Pick<SupabaseClient["auth"], "getClaims">,
  token?: string,
  nowMs: number = Date.now(),
): Promise<StaffToken | null> {
  // Expiry is checked here: getClaims throws a plain error for an expired
  // token, which would read as a server failure instead of "sign in again".
  const { data, error } = await auth.getClaims(token, { allowExpired: true });
  if (!data) {
    if (error === null || error instanceof AuthInvalidJwtError || isCredentialRejection(error)) return null;
    throw new Error(`Access-token check failed: ${error.message}`, { cause: error });
  }
  const claims = staffClaims.safeParse(data.claims);
  if (!claims.success || claims.data.exp * 1000 <= nowMs) return null;
  return {
    userId: claims.data.sub,
    sessionId: claims.data.session_id,
    email: claims.data.email || null,
    // The first proof: a later step (a second factor, which the session itself
    // can add) must not restart the age limit.
    signedInAt: Math.min(...claims.data.amr.map((step) => step.timestamp)) * 1000,
  };
}

/** Whether a staff sign-in made at `signedInAt` has reached its age limit by `nowMs`. */
export function signInEnded(signedInAt: number, nowMs: number = Date.now()): boolean {
  return nowMs - signedInAt > STAFF_SIGN_IN_MAX_MS;
}

const BEARER = /^Bearer\s+(\S+)\s*$/i;

/** The token in an `Authorization: Bearer <token>` header, as `adminFetch` sends it. */
export function bearerToken(headers: Headers): string | null {
  return headers.get("authorization")?.match(BEARER)?.[1] ?? null;
}
