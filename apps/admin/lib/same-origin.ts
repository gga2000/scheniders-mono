/**
 * Whether a write came from the console's own pages: the console's API trusts
 * the staff sign-in cookie, so a page on another site that a signed-in staff
 * member opens must not be able to send one. The rule is shared with the
 * merchant app (packages/shared/src/same-origin.ts).
 */
export { isOwnPageWrite } from "@scheniders/shared/same-origin";

export const CROSS_SITE_WRITE = "This change did not come from the staff console, so it was refused.";

/**
 * Whether a read that does something (the export starts a download and writes
 * a staff-log row) was asked for by the console's own page. The Export button
 * opens it from a console page, which the browser marks "same-origin".
 * Anything else is refused: a link, image or frame on another site sends
 * "cross-site"; a link opened from a mail or chat app, like an address typed
 * by hand, sends "none", so it could start a download with the staff cookie
 * from outside the console; a request with no Sec-Fetch-Site came from no
 * browser page.
 */
export function isOwnPageRead(headers: Headers): boolean {
  return headers.get("sec-fetch-site") === "same-origin";
}

export const CROSS_SITE_READ = "This download did not start from the staff console, so it was refused.";
