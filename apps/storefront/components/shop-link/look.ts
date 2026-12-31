/**
 * The look of a wholesale shop's page, Fermi's own: the hill, one big number,
 * heavy rounded letters, few words. Its colours are the merchant app's, not the
 * store's (apps/platform/components/wholesale/look.ts).
 */

/** Names, titles and numbers. */
export const DISPLAY = "font-[family-name:var(--font-fermi-digits),var(--font-fermi-display),var(--font-plex-arabic)]";
/** Everything else. */
export const TEXT = "font-[family-name:var(--font-plex-arabic)]";

export const CARD = "rounded-[22px] bg-white";
export const QUIET = "text-[#66605a]";
export const RED = "text-[#c9252f]";
export const GREEN = "text-[#1a7440]";

const BUTTON = "inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-bold transition-transform active:scale-[0.98] disabled:active:scale-100";
/** Sends or agrees. */
export const GREEN_BUTTON = `${BUTTON} bg-[#1f7a4a] text-white disabled:opacity-55`;
export const SOFT_BUTTON = `${BUTTON} bg-[#f1ebdf] text-[#1d1715] disabled:opacity-55`;
export const WHITE_BUTTON = `${BUTTON} bg-white text-[#1d1715] disabled:opacity-55`;

/** Something to look at once. */
export const NOTE = "rounded-[18px] bg-[#ffe9c9] px-4 py-3 text-[15px] font-semibold leading-snug text-[#5b3a05]";
export const GOOD_NOTE = "rounded-[18px] bg-[#1d6b40] px-4 py-3 text-[15px] font-bold leading-snug text-white";
