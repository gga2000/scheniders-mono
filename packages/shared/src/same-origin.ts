/**
 * Whether a request that changes something came from the app's own pages.
 *
 * Routes that sign the caller in from the session cookie trust whatever
 * request the browser attaches that cookie to. SameSite does not stop a page
 * on another subdomain of the same site: stores live on <slug>.usefermi.com
 * and the merchant app on app.usefermi.com, so a script on any store page
 * (a merchant's own tag manager, say) can send a write to the app and the
 * browser adds the visitor's app cookie to it. Browsers name the page a
 * request came from in the Origin header (and say same-origin, same-site or
 * cross-site in Sec-Fetch-Site), and a page cannot change either, so a write
 * is let through only when the page was the app's own. Reads (GET, HEAD,
 * OPTIONS) change nothing.
 */
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isOwnPageWrite(method: string, headers: Headers, host: string): boolean {
    if (READS.has(method.toUpperCase())) return true;

    const origin = headers.get("origin");
    if (origin !== null) {
        // "null" comes from sandboxed frames and privacy redirects: no page to trust.
        if (!URL.canParse(origin)) return false;
        return new URL(origin).host === host;
    }
    // Older browsers leave Origin off same-origin writes but say where the
    // request came from here. A request with neither came from no browser page.
    return headers.get("sec-fetch-site") === "same-origin";
}
