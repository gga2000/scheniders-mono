import { NextResponse } from "next/server";
import { isOwnPageWrite } from "@scheniders/shared/same-origin";

export const CROSS_SITE_WRITE = "This change did not come from the Fermi app, so it was refused.";

/**
 * Call first in every route that signs the caller in from the session cookie
 * and changes something (lib/auth/cookie-writes-guarded.test.ts holds every
 * such route to it). Stores share the app's site (<slug>.usefermi.com and
 * app.usefermi.com), so the browser sends the app's cookie with a store
 * page's request: without this, a script on any store could set a visitor's
 * password, add a passkey to their account or sign them into another one.
 * Bearer-token routes (requireRequestCaller) need no check: a page elsewhere
 * cannot read the token to send it.
 *
 * Returns the refusal to send, or null when the write came from the app's own
 * page.
 */
export function refuseCrossSiteWrite(request: Request): NextResponse | null {
    if (isOwnPageWrite(request.method, request.headers, new URL(request.url).host)) return null;
    return NextResponse.json({ success: false, code: "cross_site", error: CROSS_SITE_WRITE }, { status: 403 });
}

/**
 * Whether the signed-in account is a staff member's look-only "View as
 * merchant" account (app_metadata is set by the staff console only). It must
 * never get a password or passkey of its own: with one, staff could sign in
 * as it outside the console.
 */
export function isSupportViewer(user: { app_metadata?: Record<string, unknown> }): boolean {
    return user.app_metadata?.support_viewer === true;
}

export const SUPPORT_VIEWER_ACCOUNT = "A look-only support view cannot change how this account signs in.";
