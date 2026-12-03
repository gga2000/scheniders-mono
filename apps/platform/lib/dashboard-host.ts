// =====================================================================
// The dashboard's one address: app.usefermi.com
// =====================================================================
// A page opened on an old address moves to the same path and query on the
// new one (308). Only pages and the email-link route (/api/auth/confirm, see
// its handler): the middleware never runs on any other /api route, so
// Prime's and Interakt's webhooks, QStash callbacks, crons and the merchant
// MCP keep answering on the old addresses.
//
// Old addresses that move:
// - scheniders-platform.vercel.app (3 Dec 2026). The robot check (Turnstile)
//   never listed it, so nobody could sign in there.
// - schenidersapp.xyz (3 Dec 2026), the address before Fermi. Supabase Auth's
//   Site URL is app.usefermi.com from that day, so a Google sign-in started
//   on schenidersapp.xyz could no longer come back to it.
// An old address is added here only once the new one can sign its people in
// (Supabase Auth URL configuration and the Turnstile hostname list name the
// new address); before that, sending them over would lock them out.
// Vercel's per-deployment hosts (<project>-<hash>.vercel.app) never move.
// =====================================================================

export interface DashboardHosts {
    /** The dashboard's address. */
    to: string;
    /** Old addresses whose pages move to it, lowercase, without a port. */
    from: readonly string[];
}

export const DASHBOARD_HOSTS: DashboardHosts = {
    to: "app.usefermi.com",
    from: ["schenidersapp.xyz", "scheniders-platform.vercel.app"],
};

/**
 * Where a request on an old dashboard address goes, or null to serve it
 * here. Only GET and HEAD move: a form post redirected to another origin
 * would arrive without its body.
 */
export function dashboardRedirectUrl(
    hosts: DashboardHosts,
    request: { host: string | null; method: string; pathname: string; search: string },
): string | null {
    if (!request.host) return null;
    if (request.method !== "GET" && request.method !== "HEAD") return null;
    const host = request.host.split(":")[0].trim().toLowerCase();
    if (host === hosts.to || !hosts.from.includes(host)) return null;
    return `https://${hosts.to}${request.pathname}${request.search}`;
}
