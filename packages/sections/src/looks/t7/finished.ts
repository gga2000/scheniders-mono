import { z } from "zod";

/** A colour, or nothing yet: the editor adds a new row empty, and a row that
 *  its section refuses would hide the whole section from the store. */
export const hexOrEmpty = z.string().regex(/^(#[0-9a-fA-F]{6})?$/);

/** The rows a merchant has filled in; the look's own while there are fewer than it needs. */
export function finished<T>(rows: readonly T[], isFilled: (row: T) => boolean, own: readonly T[], least = 1): T[] {
  const filled = rows.filter(isFilled);
  return filled.length >= least ? filled : [...own];
}
