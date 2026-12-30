// How high the brass bar rests over a place of the row, in heights of the
// tallest photo. Pure: the server draws the standing picture with it, and
// `use-row` every frame after that.

/** Pixels from the feet to the top edge in every photo of a woman. */
export const PHOTO_HIGH = 1200;
/** The one the bar is over stands a step forward: a little larger, and lower on
 *  the floor. So she still does not reach the one who wears the next length. */
export const FORWARD = 1.02;
export const STEP = 0.014;
/** The top of a head in its photo, from the photo's lower edge. */
const TOP = 1 - 8 / PHOTO_HIGH;

/** `at`: a place in the row, in women from the shortest. Between two of them
 *  the bar changes from one head to the other over the gap of their shoulders. */
export function headAt(at: number, scales: readonly number[]): number {
  const i = Math.max(0, Math.min(scales.length - 2, Math.floor(at)));
  const here = scales[i];
  const next = scales[i + 1] ?? here;
  const t = Math.min(1, Math.max(0, (at - i - 0.3) / 0.4));
  return FORWARD * TOP * (here + (next - here) * t * t * (3 - 2 * t)) - STEP;
}
