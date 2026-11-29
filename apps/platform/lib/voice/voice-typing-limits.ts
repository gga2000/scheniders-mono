/**
 * Limits for the text-box mic where the browser has no free speech service
 * (Brave, Firefox, Opera) and Gemini types the words instead. Kept apart from
 * the Gemini code so the browser can read them without pulling that in.
 */

/** Half a minute fills any text box; the recorder stops itself there. */
export const VOICE_TYPING_MAX_SECONDS = 30;

/** ~120 KB at the recorder's 32 kbit/s; 1 MB covers browsers that ignore it. */
export const VOICE_TYPING_MAX_BYTES = 1_048_576;

/** Each store's daily allowance. Every one is a paid Gemini call. */
export const VOICE_TYPING_DAILY_LIMIT = 300;

/**
 * Each member's own share of the store's day, so one member (any role may
 * type by voice) cannot use up the whole store's allowance.
 */
export const VOICE_TYPING_DAILY_LIMIT_PER_MEMBER = 100;
