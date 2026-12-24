import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServerFetch } from "@scheniders/shared/supabase-fetch";
import { env } from "@/lib/admin-env";
import { NEXT_PAGE, pageAfterSignIn } from "@/lib/page-after-sign-in";

export const dynamic = "force-dynamic";

/**
 * GET /auth/callback?code=…&next=…: where Google sends staff back, through
 * Supabase, after "Continue with Google" on the login page. The one-time code
 * becomes the console's cookie session; it works only in the browser that
 * started the sign-in, which holds its PKCE cookie. Then staff go on to the
 * page they asked for, where the middleware checks the staff row and the age
 * limit as for a password sign-in: a Google login that is not staff is sent
 * to /login?error=forbidden and signed out there.
 *
 * No code (Google was closed or refused, or the address was opened by hand),
 * or a code that does not exchange: back to the login page, which says the
 * Google sign-in did not finish.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { origin, searchParams } = request.nextUrl;
  const next = pageAfterSignIn(searchParams.get(NEXT_PAGE));

  const notFinished = () => {
    const login = new URL("/login", origin);
    login.searchParams.set("error", "google");
    if (next !== "/") login.searchParams.set(NEXT_PAGE, next);
    return NextResponse.redirect(login);
  };

  const code = searchParams.get("code");
  if (!code) return notFinished();

  const response = NextResponse.redirect(new URL(next, origin));
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { fetch: supabaseServerFetch() },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // The server Sentry config reports console.error. Status and code only:
    // the message can quote what the browser sent.
    console.error("[auth/callback] Google sign-in code not exchanged", { status: error.status, code: error.code });
    return notFinished();
  }
  return response;
}
