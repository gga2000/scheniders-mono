// A look's large words, cut two ways: long lines as wide as a phone, and a
// short stack for the room a computer leaves beside a scene. The look's own
// stylesheet shows the one that fits (`<look>-words-long`, `-short`).

import type { CSSProperties } from "react";
import { FitLines, hangs, posterLines } from "../../helpers/fit";
import { cn } from "../../helpers/utils";

/** Letters in one line of either. */
const LONG_LINE = 15;
const SHORT_LINE = 7;

export interface LargeWordsProps {
  title: string;
  field?: string;
  as?: "h1" | "h2";
  className?: string;
}

/** `shortLine`: letters in a line of the stack, fewer where it has more height. */
export function LargeWords({ look, shortLine = SHORT_LINE, title, field, as: Tag = "h2", className }: LargeWordsProps & { look: string; shortLine?: number }) {
  const long = posterLines(title, LONG_LINE, 2);
  const short = posterLines(title, shortLine, 3);
  return (
    <Tag data-hangs={hangs(long.at(-1) ?? "") || undefined} className={cn(`${look}-words font-bk-display`, className)} style={{ "--long": long.length, "--short": short.length } as CSSProperties}>
      <FitLines lines={long} field={long.length === 1 ? field : undefined} className={`${look}-words-long`} />
      <FitLines lines={short} ghost className={`${look}-words-short`} />
    </Tag>
  );
}
