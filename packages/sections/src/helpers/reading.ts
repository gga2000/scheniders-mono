import type { LocaleCode } from "@scheniders/shared";

/** Arabic-script locales read right-to-left inside this LTR document, so
 *  rows that carry text flip their VISUAL order with a class — never `dir`.
 *  Lives in helpers so the shared primitives can read it without pulling
 *  the express layout's string table into every bundle. */
export function readsRtl(locale: LocaleCode): boolean {
  return locale !== "en";
}

/** A title whose words each move on their own is a row of boxes, and a row
 *  runs one way only. On an English page that is still from the right when the
 *  title itself is Arabic: a product's name, or words not translated yet. */
export function wordsRunRtl(title: string, locale: LocaleCode): boolean {
  return readsRtl(locale) || /^\P{L}*[\u0590-\u08FF]/u.test(title);
}

/** The reading edge as flex-column alignment classes: right for Arabic and
 *  Kurdish, left for English. Physical sides on purpose — the document is
 *  always LTR, so `start` would be the left edge in every locale. */
export function readingAlignClass(locale: LocaleCode): string {
  return readsRtl(locale) ? "items-end text-right" : "items-start text-left";
}

/** A row whose first child leads: on the right for Arabic and Kurdish, on the
 *  left for English (a label and its amount, an icon and its line). */
export function readingRowClass(locale: LocaleCode): string {
  return readsRtl(locale) ? "flex-row-reverse" : "flex-row";
}

/** Text on the reading edge. For labels and spans: the storefront's plaintext
 *  bidi rule already puts a paragraph there, never a label. */
export function readingTextClass(locale: LocaleCode): string {
  return readsRtl(locale) ? "text-right" : "text-left";
}

/** A name on one line that ends after the last whole word it has room for.
 *  Half the shops are called something in both languages («عالم الموبايل
 *  Baghdad»), and such a line runs both ways: the «…» of `truncate` eats
 *  letters out of its middle. A single word too long still ends in «…». */
export const WHOLE_WORDS_LINE =
  "line-clamp-1 text-ellipsis supports-[max-height:1lh]:block supports-[max-height:1lh]:max-h-[1lh]";
