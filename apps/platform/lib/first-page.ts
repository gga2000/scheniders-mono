/**
 * The first page a new owner sees, the same one the confirm email opens
 * (packages/supabase/templates/confirm-signup.html). The welcome to the setup
 * guide pops up there; it never shows on the store wizard (/store/onboarding),
 * where /store sends a brand-new shop (Ali, 3 Dec).
 */
export const FIRST_PAGE = "/orders";

/** Where the auth server is told a new owner's confirm link returns, on the app at `origin`. */
export function confirmMailReturn(origin: string): string {
    return `${origin}/api/auth/callback?next=${FIRST_PAGE}`;
}
