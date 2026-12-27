import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { supabaseServerFetch } from "@scheniders/shared/supabase-fetch";
import { env } from "@/lib/env";

/**
 * The sign-in client of a route a link lands on (/api/auth/confirm,
 * /api/auth/callback): it reads the session this browser came with and writes
 * the one it opens onto `response`, the redirect the route answers with.
 */
export function redirectClient(request: NextRequest, response: NextResponse) {
    return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        global: { fetch: supabaseServerFetch() },
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                    response.cookies.set(name, value, options);
                });
            },
        },
    });
}
