import type { CSSProperties } from "react";

/** Digits and Latin letters: these the face for figures has ("42", "XL"). */
export const inFigures = (label: string): boolean => /^[\x20-\x7e]+$/.test(label);

/** What a row of boxes tells the stylesheet about its labels: whether all of
 *  them can be set in figures, and how long the longest is. */
export const labelled = (labels: string[]) => ({
  "data-figures": labels.every(inFigures) || undefined,
  style: { "--chars": Math.max(...labels.map((label) => label.length)) } as CSSProperties,
});
