// The look's large words, cut two ways: long lines as wide as a phone, and a
// short stack to stand beside the rail on a computer. The stylesheet shows the
// one that fits.

import type { CSSProperties } from "react";
import { FitLines, hangs, posterLines } from "../../../helpers/fit";
import { cn } from "../../../helpers/utils";

/** Letters in one line of either. */
const LONG_LINE = 15;
const SHORT_LINE = 7;

export function RailTitle({ title, field, as: Tag = "h2", className }: { title: string; field?: string; as?: "h1" | "h2"; className?: string }) {
  const long = posterLines(title, LONG_LINE, 2);
  const short = posterLines(title, SHORT_LINE, 3);
  return (
    <Tag data-hangs={hangs(long.at(-1) ?? "") || undefined} className={cn("t1r-words font-bk-display", className)} style={{ "--long": long.length, "--short": short.length } as CSSProperties}>
      <FitLines lines={long} field={long.length === 1 ? field : undefined} className="t1r-words-long" />
      <FitLines lines={short} ghost className="t1r-words-short" />
    </Tag>
  );
}
