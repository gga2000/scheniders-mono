// A piece without a photo: a board with its name, as large as it goes.

import { FitLines, posterLines } from "../../../helpers/fit";

/** Letters in one line of the name. */
const BOARD_LINE = 7;

export function Named({ name }: { name: string }) {
  return (
    <span className="t1k-named font-bk-display">
      <FitLines lines={posterLines(name, BOARD_LINE, 4)} ghost />
    </span>
  );
}
