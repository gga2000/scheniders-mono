// The one curve of the hair shop: a photo, the edge of a sheet, a section's
// end are all cut along the same soft wave, the way a lock of hair lies.

const svg = (path: string) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='${path}'/%3E%3C/svg%3E")`;

/** Two photos side by side make one whole wave, so a row of them is a lock:
 *  the first runs up, the second down. */
const LOCKS = [svg("M0 8C36.4 8 63.6 0 100 0V92C63.6 92 36.4 100 0 100Z"), svg("M0 0C36.4 0 63.6 8 100 8V100C63.6 100 36.4 92 0 92Z")] as const;
export const lockOf = (index: number) => LOCKS[index % 2 === 0 ? 0 : 1];

/** The ground under a wave: high at its left end, or at its right. */
export const RISES = { left: svg("M0 0C36.4 0 63.6 100 100 100H0Z"), right: svg("M0 100C36.4 100 63.6 0 100 0V100Z") } as const;
/** The same down a side, one whole wave: the ground is on its left, or right. */
export const SIDES = { left: svg("M0 0H100C100 18 0 32 0 50S100 82 100 100H0Z"), right: svg("M100 0H0C0 18 100 32 100 50S0 82 0 100H100Z") } as const;
