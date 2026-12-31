// =====================================================================
// Poster type: words set as wide as the box they stand in
// =====================================================================
// A title on a look can be a poster: its size comes from the box and
// from the words themselves, never from a guess at how wide they run. All
// of it is CSS and drawn on the server: the hidden copy of the words
// measures what is left of the line at 1em, and the visible one grows by
// exactly that ratio. `--fit-max` caps a short word before it outgrows the
// height it has. A browser without the maths (before 2023) sizes the line
// from its number of letters instead.
// =====================================================================

import { Fragment, type CSSProperties, type ReactNode } from "react";
import { cn } from "./utils";

export const FIT_CSS = `
@property --fit-w{syntax:"<length>";initial-value:0px;inherits:true}
.fit{--fit-w:initial;--fit-s:var(--fit-w,9999px);display:flex;width:100%;container-type:inline-size;font-size:1rem;white-space:nowrap}
.fit::after{content:attr(data-fit);visibility:hidden}
.fit>span{--fit-w:100cqi;--fit-a:var(--fit-w);flex-grow:1;container-type:inline-size}
.fit>span>span{--fit-s:inherit;--fit-w:100cqi;--fit-r:tan(atan2(var(--fit-a),var(--fit-a) - var(--fit-w)));display:block;inline-size:var(--fit-a);font-size:clamp(1em,1em*var(--fit-r),var(--fit-max,infinity*1px) - var(--fit-s))}
.fit [data-fit]::before{content:attr(data-fit)}
.fit-marked>span>span{padding-top:.24em}
.fit-lines::after,.fit-lines [data-fit]::before{white-space:pre}
@supports not (font-size:calc(1px*tan(atan2(1px,1px)))){.fit::after{content:none}.fit>span>span{inline-size:auto;font-size:min(calc(168cqi/var(--fit-n)),var(--fit-max,99rem))}}
`.replace(/\n/g, "");

interface FitProps {
  text: string;
  /** Any length: the largest the letters may get. */
  max?: string;
  /** Decoration: seen, but not read aloud, selected or indexed. */
  ghost?: boolean;
  /** The setting these words come from, for editing them in place. */
  field?: string;
  className?: string;
  /** What stands in the line after the words. The look that draws it widens
   *  the measuring copy (`.fit::after`) by as much. */
  children?: ReactNode;
}

export function Fit({ text, max, ghost, field, className, children }: FitProps) {
  const style = { "--fit-n": Math.max(text.length, 3), ...(max && { "--fit-max": max }) } as CSSProperties;
  return (
    <span aria-hidden={ghost} data-fit={text} className={cn("fit", className)} style={style}>
      <span>
        {ghost ? (
          <span data-fit={text} />
        ) : (
          <span data-i18n-field={field}>
            {text}
            {children}
          </span>
        )}
      </span>
    </span>
  );
}

/** Lines of one size: the widest of them fills the box. */
export function FitLines({ lines, max, ghost, field, className }: Omit<FitProps, "text" | "children"> & { lines: string[] }) {
  const text = lines.join("\n");
  const style = { "--fit-n": Math.max(3, ...lines.map((l) => l.length)), ...(max && { "--fit-max": max }) } as CSSProperties;
  return (
    <span aria-hidden={ghost} data-fit={text} className={cn("fit fit-lines", className)} style={style}>
      <span>
        {ghost ? (
          <span data-fit={text} />
        ) : (
          <span data-i18n-field={field}>
            {lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && " "}
                <span className="block">{line}</span>
              </Fragment>
            ))}
          </span>
        )}
      </span>
    </span>
  );
}

const wordsOf = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const longest = (lines: string[]) => Math.max(1, ...lines.map((l) => l.length));

/** `words` in `count` lines. Every way to cut them; the longest line decides. */
function cutInto(words: string[], count: number): string[] {
  const best = { width: Infinity, lines: words.length > 0 ? [words.join(" ")] : [] };
  const cut = (from: number, left: number, lines: string[]) => {
    if (left === 1) {
      const all = [...lines, words.slice(from).join(" ")];
      const width = longest(all);
      if (width < best.width) Object.assign(best, { width, lines: all });
      return;
    }
    for (let to = from + 1; to <= words.length - left + 1; to++) cut(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
  };
  if (count > 1) cut(0, count, []);
  return best.lines;
}

/** The words cut into lines of about the same length, `perLine` letters or
 *  more in each, so every line fills its box at a like size. */
export function posterLines(text: string, perLine: number, most = 3): string[] {
  const words = wordsOf(text);
  return cutInto(words, Math.min(words.length, most, Math.max(1, Math.round(text.trim().length / perLine))));
}

/** The words cut into as many lines as let them stand largest in a box that
 *  is `shape` times as wide as it is high. One line more has to be worth it:
 *  a sentence that stays together reads better than one a hair larger. */
export function boxLines(text: string, shape: number, most = 3): string[] {
  const words = wordsOf(text);
  // A letter of the title faces is about half as wide as it is high, and a
  // line stands 1.4 times as high as its letters.
  const size = (lines: string[]) => Math.min(shape / (longest(lines) * 0.5), 1 / (lines.length * 1.4));
  let best = cutInto(words, 1);
  for (let count = 2; count <= Math.min(words.length, most); count++) {
    const lines = cutInto(words, count);
    if (size(lines) > size(best) * 1.05) best = lines;
  }
  return best;
}

/** Letters that say part of what they are under the line: by their dots, or
 *  by the bowl they end a word with. */
const BELOW = /[بپجچيیېێإڕgjpqy]|[حخعغى](?=\s|$)/;
export const hangs = (line: string): boolean => BELOW.test(line);

/** Marks that stand over their letters (the last of them over a Kurdish ڵ):
 *  under another line they need room. */
const OVER = /[\u064B-\u0652\u0670\u06B5]/;

/** A sentence as a stack of poster lines (`--stack` of them): lines of
 *  `perLine` letters, or as many as fill a box of that `shape`. The spaces
 *  stay between the lines, so it is read, copied and edited as one sentence.
 *  `data-hangs`: what stands under the last line may not cover its feet. */
export function Poster({ text, perLine, shape, most }: { text: string; perLine: number; shape?: number; most?: number }) {
  const lines = shape ? boxLines(text, shape, most) : posterLines(text, perLine, most);
  return (
    <span className="block" data-hangs={hangs(lines.at(-1) ?? "") || undefined} style={{ "--stack": Math.max(lines.length, 1), "--longest": longest(lines) } as CSSProperties}>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <Fit text={line} className={i > 0 && OVER.test(line) ? "fit-marked" : undefined} />
        </Fragment>
      ))}
    </span>
  );
}
