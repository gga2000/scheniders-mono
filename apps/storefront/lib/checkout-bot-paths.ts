/** The routes the store's order pages post to, and wake with a GET when the shopper starts (warmOrderRoute). */
export const ORDER_ROUTES = ["/api/checkout/orders", "/api/basket/order", "/api/group-basket/order"] as const;

/**
 * Paths whose POSTs carry a Vercel BotID token. The browser path is what
 * counts: v2 stores post to /api/checkout/orders, a basket the team sent to
 * /api/basket/order and one several people filled to /api/group-basket/order;
 * legacy checkout pages call the submitCheckout server action on their own URL
 * (custom domain or /s/<tenant>/checkout). Booking stores post to
 * /api/booking.
 */
export const CHECKOUT_BOT_PROTECTED_PATHS = [...ORDER_ROUTES, "/api/booking", "/checkout", "/s/*/checkout"] as const;

/**
 * First path segment of BotID's same-origin challenge and proxy routes, which
 * `withBotId` (botid/next/config) adds as rewrites to api.vercel.com. They are
 * not store pages, so the proxy must leave them alone instead of rewriting
 * them under /s/<tenant>/ on a subdomain or custom domain.
 */
export const BOTID_ROUTE_PREFIX = "/149e9513-01fa-4fb0-aad4-566afd725d1b/";
