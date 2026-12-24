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

export const PHONE_DISPLAY = "font-[family-name:var(--font-fermi-display),var(--font-geist-sans)]";
