// The look's large gold words, cut two ways: long lines as wide as a phone,
// and a short stack to stand beside a scene on a computer. The stylesheet
// shows the one that fits; `ghost` is the copy seen through the glass.

import type { CSSProperties } from "react";
import { FitLines, posterLines } from "../../../helpers/fit";
import { cn } from "../../../helpers/utils";

/** Letters in one line of either. */
const LONG_LINE = 13;
const SHORT_LINE = 6;

interface GoldTitleProps {
  title: string;
  as?: "h1" | "h2" | "span";
  ghost?: boolean;
  className?: string;
}

export function GoldTitle({ title, as: Tag = "h2", ghost, className }: GoldTitleProps) {
  const long = posterLines(title, LONG_LINE, 2);
  const short = posterLines(title, SHORT_LINE, 2);
  return (
    <Tag className={cn("t1l-gold font-bk-display", className)} style={{ "--long": long.length, "--short": short.length } as CSSProperties}>
      <FitLines lines={long} ghost={ghost} field={long.length === 1 ? "title_i18n" : undefined} className="t1l-gold-long" />
      <FitLines lines={short} ghost className="t1l-gold-short" />
    </Tag>
  );
}
