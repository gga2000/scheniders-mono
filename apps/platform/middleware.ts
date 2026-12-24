import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
    FIRST_TOUCH_COOKIE,
    FIRST_TOUCH_MAX_AGE,
    readFirstTouch,
    serializeFirstTouch,
} from '@scheniders/shared/signup-door';
import { DeadlineError, createDeadline, supabaseServerFetch } from '@scheniders/shared/supabase-fetch';
import { DASHBOARD_HOSTS, dashboardRedirectUrl } from '@/lib/dashboard-host';

/**
 * How long a page may wait for its session to be refreshed. auth-js re-sends a
 * failed refresh for 30 seconds on its own, so the request limit is not enough.
 */
const SESSION_REFRESH_LIMIT_MS = 8_000;

/**
 * Next.js Middleware — Supabase session refresh (@supabase/ssr), the move
 * of dashboard pages from an old address to the new one (lib/dashboard-host),
 * and the first tagged link a visitor came in on (FIRST_TOUCH_COOKIE), which
 * the signup route turns into the new shop's door.
 *
 * After the cookie migration the session lives in cookies, so the server can
 * refresh it. Calling supabase.auth.getClaims() here rotates the access-token
 * cookie when it's near expiry — server-side, on a fresh connection — which
 * eliminates the old "reopen after idle → token refresh hangs on a stale TCP
 * socket" stall. The rotated cookie is written onto the response so the next
 * client request already has a fresh token.
 *
 * Refresh-only for now: route protection stays in the client auth guard. A
 * server-side unauthenticated→/login redirect can be layered on once the cookie
 * flow is confirmed in production.
 */
export async function middleware(request: NextRequest) {
    const moved = dashboardRedirectUrl(DASHBOARD_HOSTS, {
        host: request.headers.get('host'),
        method: request.method,
        pathname: request.nextUrl.pathname,
        search: request.nextUrl.search,
    });
    if (moved) return NextResponse.redirect(moved, 308);

    let response = NextResponse.next({ request });

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            global: { fetch: supabaseServerFetch(SESSION_REFRESH_LIMIT_MS) },
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
                    response = NextResponse.next({ request });
                    cookiesToSet.forEach(({ name, value, options }) =>
                        response.cookies.set(name, value, options),
                    );
                },
            },
        },
    );

    // getClaims refreshes an expiring session (rotating the cookie) and then
    // checks the token against the project's ES256 public key locally, with
    // the key set cached across requests. getUser called Supabase Auth on
    // every page and in-app click: p50 170 ms in Sentry (audit R1 speed #3).
    // (Do not gate or branch on the result here — refresh is the only job.)
    // When the auth server does not answer in time the page opens with the
    // session it came with, as after any other failed refresh, and the browser
    // client refreshes it.
    try {
        await createDeadline(SESSION_REFRESH_LIMIT_MS)(supabase.auth.getClaims());
    } catch (error) {
        if (!(error instanceof DeadlineError)) throw error;
        console.error('[middleware] Session refresh timed out', { path: request.nextUrl.pathname });
    }

    // The first tagged link only: a later visit never overwrites it.
    if (!request.cookies.has(FIRST_TOUCH_COOKIE)) {
        const first = readFirstTouch(request.nextUrl.searchParams);
        if (first) {
            response.cookies.set(FIRST_TOUCH_COOKIE, serializeFirstTouch(first), {
                maxAge: FIRST_TOUCH_MAX_AGE,
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
                path: '/',
            });
        }
    }

    return response;
}

export const config = {
    matcher: [
        // Run on page navigations only. Exclude API routes (they authenticate via
        // the Authorization header), static assets, and the Sentry tunnel
        // (/monitoring), which must accept error reports from signed-out pages,
        // the Vercel Analytics / Speed Insights endpoints (/_vercel), and the
        // Android app's APK (/downloads) and asset links (/.well-known).
        '/((?!api|monitoring|_vercel|_next/static|_next/image|favicon.ico|favicon-|icons|manifest.json|till.webmanifest|sw.js|whatsapp|downloads|\\.well-known).*)',
    ],
};
