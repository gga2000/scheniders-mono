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
 * The shop's products go with each recording so Gemini can pick the ones
 * said. Capped so a huge catalogue cannot run up one listen's bill.
 */
export const VOICE_CATALOGUE_MAX_LINES = 400;
export const VOICE_CATALOGUE_MAX_CHARS = 120;

/**
 * The most the product list may add to a request: every line at the cap, at
 * 3 bytes a character (Arabic takes 2), plus its quotes and comma. The route
 * refuses a body declared bigger than the recording cap plus this before
 * reading it.
 */
export const VOICE_CATALOGUE_MAX_BYTES = VOICE_CATALOGUE_MAX_LINES * (VOICE_CATALOGUE_MAX_CHARS * 3 + 3);

/** One product line as Gemini reads it: spaces collapsed, cut to the cap. The browser and the server cut alike. */
export function voiceCatalogueLabel(text: string): string {
    return text.replace(/\s+/g, " ").trim().slice(0, VOICE_CATALOGUE_MAX_CHARS);
}
