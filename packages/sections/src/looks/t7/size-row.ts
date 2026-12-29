/** As many of a product's sizes as fit in one row under its photo, and how
 *  many are left out. `width` guesses one label's box, `room` is what a photo
 *  half a phone wide leaves, both in pixels. */
export function sizeRow<T extends { label: string }>(sizes: T[], width: (label: string) => number, room = 160): { shown: T[]; more: number } {
  let used = 0;
  const n = sizes.findIndex((s) => (used += width(s.label)) > room);
  const shown = n < 0 ? sizes : sizes.slice(0, Math.max(1, n));
  return { shown, more: sizes.length - shown.length };
}
