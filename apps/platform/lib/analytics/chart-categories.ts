/**
 * How many categories a ranked list shows before the rest fold into one neutral row,
 * so a list never grows a long tail of one-order reasons.
 */

/**
 * Keep the first `keep` rows (input is already sorted by size) and fold the tail
 * into one row built by `merge`. Returns the rows untouched when the tail is at most
 * one row (folding a single row into "Other" would only rename it).
 */
export function foldTail<T>(rows: T[], keep: number, merge: (tail: T[]) => T): T[] {
    if (rows.length <= keep + 1) return rows;
    return [...rows.slice(0, keep), merge(rows.slice(keep))];
}
