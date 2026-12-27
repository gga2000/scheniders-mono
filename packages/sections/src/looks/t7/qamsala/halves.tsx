// A few words printed across a zip: half of them on each side of it, so the
// zip never runs over a letter. One word opens between two of its letters;
// more words stand two to a row, read across.

import { cn } from "../../../helpers/utils";
import { emWidth } from "../../t3/mist/letters";
import { openWord } from "../stretch-word";
import { LEATHER_FROM } from "./zip";

const JOIN = "\u200d";

/** The rows, each the part read first and the part read after it. */
export function halvesOf(text: string): [string, string][] {
  const words = text.trim().split(/\s+/);
  return Array.from({ length: Math.ceil(words.length / 2) }, (_, i) => {
    const [a, b] = words.slice(i * 2, i * 2 + 2);
    if (b) return [a, b];
    const { first, last, joined } = openWord(a, "middle");
    return joined ? [first + JOIN, JOIN + last] : [first, last];
  });
}

export function Halves({ text, stretch, high }: { text: string; stretch: number; high: string }) {
  const rows = halvesOf(text);
  const arabic = /\p{Script=Arabic}/u.test(text);
  const widest = Math.max(...rows.flat().map(emWidth)) * stretch;
  const size = `min(calc((48.5vw - var(--one)*${LEATHER_FROM}) / ${widest.toFixed(2)}),calc(${high} / ${(rows.length * 1.25).toFixed(2)}))`;
  return (
    <span aria-hidden="true" className="flex flex-col [direction:ltr]" style={{ fontSize: size }}>
      {rows.map(([first, last], i) => (
        <span key={i} className="grid grid-cols-2">
          {(arabic ? [last, first] : [first, last]).map((part, side) => (
            <span key={side} className={cn("whitespace-nowrap", side === 0 ? "text-right" : "text-left")} style={{ [side === 0 ? "paddingRight" : "paddingLeft"]: `calc(var(--one)*${LEATHER_FROM})` }}>
              <span data-line="" className={cn("inline-block", arabic && "[direction:rtl]")}>{part}</span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
