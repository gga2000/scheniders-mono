import { nameWidth } from "../../../helpers/name-width";

/** The width of a line on the round paper, in ems of its own size. */
const TITLE_LINE = 8.25;
const WORDS_LINE = 12.5;

/** A line of the title is as high as this many lines of the words below it. */
const TITLE_HIGH = 1.25;

/** The lines a round paper has room for under its number. */
const ROOM = 5.75;

/** The longest title, in ems, that a small round paper holds on its own. */
const SMALL_ROOM = 20;

const lines = (words: string, line: number) => (words ? Math.ceil(nameWidth(words) / line) : 0);

/** Whether a step's words stay on a round paper. A shop's own are often longer
 *  than that, and would run off its edge. */
export function fitsDoily(title: string, body: string): boolean {
  return lines(title, TITLE_LINE) * TITLE_HIGH + lines(body, WORDS_LINE) <= ROOM;
}

/** The same for the title of one of a product's details, alone on its paper. */
export function fitsSmallDoily(title: string): boolean {
  return nameWidth(title) <= SMALL_ROOM;
}
