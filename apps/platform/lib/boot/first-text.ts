/**
 * The first things a page shows, as ready text for its loading outlines. The
 * server words them (lib/boot/first-rows.ts, first-page.ts), the head script
 * writes them into the outlines while the page's code downloads
 * (lib/boot/script.ts), and hooks/use-first-text.ts keeps them there once
 * React runs. One entry per outline, one field per line of it.
 */

/** The pages whose outlines take text; an outline names its page in `data-first`. */
export type FirstPage = "orders" | "customers" | "home";

/** The global the head script leaves its painter on. */
export const PAINT_FIRST_GLOBAL = "__fermiPaintFirst";
