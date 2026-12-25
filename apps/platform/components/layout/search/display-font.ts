import { balooArabic, balooDigits } from "@/app/fonts/baloo";

/**
 * Fermi's display face for the big words and numbers. Import it only from the
 * parts of the search that load when it opens: the bar is on every page, and
 * the font must not be.
 */
export const DISPLAY_VARIABLES = `${balooArabic.variable} ${balooDigits.variable}`;
export const DISPLAY = "font-bold font-[family-name:var(--font-fermi-digits),var(--font-fermi-display),var(--font-geist-sans)]";
