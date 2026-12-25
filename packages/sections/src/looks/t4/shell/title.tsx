import type { CSSProperties } from "react";
import { nameWidth } from "../../../helpers/name-width";
import { isLatin, onTwoLines } from "./name-fit";

/** Wider than this, in ems, a title is a sentence on several lines. */
const SENTENCE = 16;

/** Kurdish letters that carry a mark over the line (ڵ ۆ ێ) or under it (ڕ),
 *  where it would touch the line next to it. */
const MARKED = /[ڵۆێڕ]/;

interface TitleProps {
  as?: "h1" | "h2";
  text: string;
  field?: string;
  className?: string;
}

/** A large title with its widths on it, in ems, for the styles
 *  (`titleSize`) to choose its size by: `--len` is all of it, `--two` the
 *  wider of two lines and `--word` its longest word. A sentence also gets
 *  more room between its lines, and so do Kurdish words with their marks. */
export function Title({ as: Tag = "h2", text, field, className }: TitleProps) {
  const len = nameWidth(text);
  const word = Math.max(...text.trim().split(/\s+/).map(nameWidth));
  return (
    <Tag
      className={className}
      data-i18n-field={field}
      data-sentence={len > SENTENCE || undefined}
      data-marked={MARKED.test(text) || undefined}
      data-latin={isLatin(text) || undefined}
      style={{ "--len": len, "--two": onTwoLines(text), "--word": word } as CSSProperties}
    >
      {text}
    </Tag>
  );
}
