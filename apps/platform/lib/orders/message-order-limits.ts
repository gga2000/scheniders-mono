/**
 * Limit for «الصق رسالة» (a pasted chat on New Order), kept apart from the
 * Gemini code so the browser can read it without pulling that in.
 *
 * The longest text read. An order's chat is a few hundred characters; this
 * leaves room for a long one, and keeps a whole copied page off the bill.
 */
export const MESSAGE_ORDER_MAX_CHARS = 4_000;
