/**
 * The first things a page shows, as ready text for its loading outlines. The
 * server words them (lib/boot/first-rows.ts, first-page.ts), the head script
 * writes them into the outlines while the page's code downloads
 * (lib/boot/script.ts), and hooks/use-first-text.ts keeps them there once
 * React runs. One entry per outline, one field per line of it.
 */

/**
 * The pages whose outlines take text. An outline names its page in `data-first`
 * and its entry in `data-row`: a page that is still arriving can hold its
 * outlines twice for a moment, and both must take the same text.
 */
export type FirstPage = "orders" | "customers" | "home" | "products";

/** The global the head script leaves its painter on. */
export const PAINT_FIRST_GLOBAL = "__fermiPaintFirst";

/** The product outlines on the loading Products page: two rows of the grid at its widest. */
export const FIRST_PRODUCTS = 10;
