import { ORDER_CATALOGUE_MAX_CHARS, ORDER_CATALOGUE_MAX_LINES } from "@/lib/orders/order-catalogue";

/**
 * Limits for «احجي الطلب» (voice order on New Order). Kept apart from the
 * Gemini code so the browser can read them without pulling that in.
 */

/** A minute of talk; the recorder stops itself there. */
export const VOICE_ORDER_MAX_SECONDS = 60;

/**
 * Largest recording accepted. The recorder makes ~32 kbit/s Opus or AAC, so a
 * full minute is ~240 KB; 2 MB leaves room for browsers that ignore the bit
 * rate. Size does not bound the bill (Gemini bills by length): the route
 * also measures the recording and refuses one past VOICE_ORDER_MAX_SECONDS.
 */
export const VOICE_ORDER_MAX_BYTES = 2_097_152;

/** Each store's daily allowance. Every listen is a paid Gemini call. */
export const VOICE_ORDER_DAILY_LIMIT = 100;

/**
 * The most the product list may add to a request. The browser sends its list
 * of the shop's products with each recording, so the answer is numbered on
 * it (the prompt carries the store's own list, read on the server). It is
 * capped by ORDER_CATALOGUE_MAX_LINES and ORDER_CATALOGUE_MAX_CHARS
 * (lib/orders/order-catalogue.ts): every line at the cap, at 3 bytes a
 * character (Arabic takes 2), plus its quotes and comma. The route refuses a
 * body declared bigger than the recording cap plus this before reading it.
 */
export const VOICE_CATALOGUE_MAX_BYTES = ORDER_CATALOGUE_MAX_LINES * (ORDER_CATALOGUE_MAX_CHARS * 3 + 3);
