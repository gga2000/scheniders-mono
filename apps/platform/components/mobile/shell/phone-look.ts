/**
 * The phone app's look: Fermi's flat fields (red, ink, one gold thing) and its
 * display face for titles. The element that uses PHONE_DISPLAY, or a parent,
 * must carry `balooArabic.variable` (app/fonts/baloo.ts).
 */
export const PHONE_LOOK = {
    red: "#d91f36",
    ink: "#1d1715",
    gold: "#ffd29a",
} as const;

/** For a block of ink on the page: a dark page is nearly ink itself, so a thin edge holds its shape there. */
export const INK_EDGE = "dark:ring-1 dark:ring-white/10";

export const PHONE_DISPLAY = "font-[family-name:var(--font-fermi-display),var(--font-geist-sans)]";

/** Digits in the display face; the element, or a parent, must carry `balooDigits.variable`. */
export const BIG_DIGITS = "font-[family-name:var(--font-fermi-digits),var(--font-geist-sans)] tabular-nums";
