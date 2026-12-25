/** When this visitor first came to the store, in ms. */
export const FIRST_SEEN_COOKIE = "sb_first";
/**
 * Request header the proxy sets on every store request: "1" on a visitor's
 * first page, else "0", so a client-sent value never survives. The cookie
 * cannot say it on that page: its answer sets the cookie, and Next adds the
 * answer's cookies to what the page reads. Kept free of imports so the proxy
 * can use it.
 */
export const FIRST_VISIT_HEADER = "x-sb-first-visit";
