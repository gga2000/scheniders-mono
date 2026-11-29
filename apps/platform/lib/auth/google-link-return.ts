/**
 * How a Google link comes back from the auth server. lib/link-google-client.ts
 * sends it to /api/auth/callback with `link=google`, so the callback can tell
 * it from a sign-in: a link that failed goes back to Settings with
 * `google_link=failed` (components/auth/auto-link-google.tsx says so), while
 * a failed sign-in still goes to the sign-in page.
 */

export const GOOGLE_LINK_RETURN_PARAM = "link";
export const GOOGLE_LINK_FAILED_PARAM = "google_link";

/** Where the auth server sends the browser back after linking Google. */
export function googleLinkCallbackUrl(origin: string): string {
    return `${origin}/api/auth/callback?${GOOGLE_LINK_RETURN_PARAM}=google&next=${encodeURIComponent("/settings")}`;
}
