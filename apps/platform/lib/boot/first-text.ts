/**
 * The first things a page shows, as ready text for its loading outlines. The
 * server words them (lib/boot/first-rows.ts, first-page.ts, first-phone.ts), the head script
 * writes them into the outlines while the page's code downloads
 * (lib/boot/script.ts), and hooks/use-first-text.ts keeps them there once
 * React runs. One entry per outline, one field per line of it.
 *
 * A line names its field in `data-line`; `data-into` is the attribute it goes
 * into, where it is not the line's text (a photo's `srcset`). `data-colour`
 * names the field with an element's colours, as class names.
 */

/**
 * The pages whose outlines take text; "phone" is whichever of the phone's
 * pages is open. An outline names its page in `data-first`
 * and its entry in `data-row`: a page that is still arriving can hold its
 * outlines twice for a moment, and both must take the same text.
 */
export type FirstPage = "orders" | "customers" | "home" | "products" | "phone";

/** One entry: a text per field, and `look`, the outline's shape in a word or a few. */
export type FirstEntry = { look?: string } & Record<string, string | undefined>;

/** A phone page's entries, by the names its outlines carry. */
export type FirstPhone = Record<string, FirstEntry>;

/** The global the head script leaves its painter on. */
export const PAINT_FIRST_GLOBAL = "__fermiPaintFirst";

/** The product outlines on the loading Products page: two rows of the grid at its widest. */
export const FIRST_PRODUCTS = 10;

/** The orders and the products a phone's list opens with: a little more than its screen holds. */
export const FIRST_PHONE_ROWS = 5;
export const FIRST_PHONE_PRODUCTS = 7;
