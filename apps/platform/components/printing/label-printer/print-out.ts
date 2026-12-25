/**
 * When each label of a run comes out of the drawn printer, while the real file
 * is being made on the server. Nobody knows how long that takes, so the labels
 * keep a steady pace, the last one stays in the slot until the file is here,
 * and a file that is quicker than the drawing sends the rest out in a rush.
 */

/** Few labels come out one by one, to be read; many of them flow. */
const SLOWEST_MS = 980;
const FASTEST_MS = 170;
/** A run that fits between the two is out in about this long. */
const RUN_MS = 9000;
const RUSH_MS = 130;

export const steadyPace = (total: number): number => Math.min(SLOWEST_MS, Math.max(FASTEST_MS, RUN_MS / total));

/** A label on its way or on the pile. */
export interface Sheet {
    /** It came out as the nth, counted from 0. */
    nth: number;
    /** Which label of the run it is. */
    index: number;
    /** Until the next one starts, in ms. */
    pace: number;
}

/**
 * The label that follows `last`, or null after the run's last. In a rush not
 * every label is drawn: the steps are large first and end one by one.
 */
export function nextSheet(last: Sheet | undefined, total: number, here: boolean): Sheet | null {
    const after = last?.index ?? -1;
    const left = total - 1 - after;
    if (left <= 0) return null;
    return {
        nth: (last?.nth ?? -1) + 1,
        index: after + (here ? Math.ceil(left / 2.5) : 1),
        pace: here ? RUSH_MS : steadyPace(total),
    };
}
