// What a shelf card and a wall tile share: the ink caption at the foot with
// the perfume's name and price, and the small flag in the corner. Plain
// markup, drawn on the server and in the wall's browser half alike.

import type { ReactNode } from "react";
import type { Perfume } from "./perfume";

interface CaptionProps {
  perfume: Pick<Perfume, "name" | "price" | "was">;
  /** One line about the scent, under the name. */
  line?: string;
  /** The price before the discount stands beside today's. */
  showWas?: boolean;
  /** What stands at the caption's far end. */
  end?: ReactNode;
}

export function Caption({ perfume, line, showWas = true, end }: CaptionProps) {
  const prices = (
    <span className="rh-pp">
      <span className="rh-p rh-num">{perfume.price}</span>
      {showWas && perfume.was && <s className="rh-num">{perfume.was}</s>}
    </span>
  );
  if (!end) {
    return (
      <span className="rh-cap">
        <b>{perfume.name}</b>
        {prices}
      </span>
    );
  }
  return (
    <span className="rh-cap">
      <span>
        <b>{perfume.name}</b>
        {line && <em>{line}</em>}
        {prices}
      </span>
      {end}
    </span>
  );
}

/** The corner flag: the shop's most ordered, or a new arrival. */
export function Flag({ fresh, children }: { fresh?: boolean; children: ReactNode }) {
  return (
    <span className="rh-flag" data-new={fresh ? "" : undefined}>
      {children}
    </span>
  );
}
