// What every moving thing in these looks asks first, and how it counts time.

/** Whether the shopper's phone asks for no movement. */
export const quiet = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

/** Seconds since the last drawing, at most `most`: a page that was away does
 *  not jump, and a first frame stamped before the touch does not run back. */
export const since = (last: number, now: number, most: number) => Math.min(most, Math.max(0, now - last) / 1000);
