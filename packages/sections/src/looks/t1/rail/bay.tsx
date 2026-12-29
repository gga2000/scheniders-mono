// One stretch of the rail with one piece on it: what every card, sheet and
// empty bag of the look is made of. Stretches that stand side by side make one
// rail. Its width is the measure of everything in it.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { Hung } from "./hung";

interface BayProps {
  name: string;
  image: string;
  /** Widths of the stretch at each screen, as an image's `sizes` lists them:
   *  [phones, computers], in vw. */
  room: readonly [number, number];
  /** The photo's own `sizes`, on a page that knows them better. */
  sizes?: string;
  /** The same piece on a woman: what the other side of the hanger shows, or
   *  what hangs beside it in a wide stretch. */
  worn?: string | null;
  /** Named here, when nothing beside it says the name. */
  alt?: string;
  first?: boolean;
  className?: string;
  children?: ReactNode;
}

/** A garment's photo is wider than its stretch, a print as wide. */
const CUT = 1.2;

export function Bay({ name, image, room, sizes: own, worn, alt, first, className, children }: BayProps) {
  const cut = isCutOut(image);
  const sizes = (scale: number) => own ?? `(min-width:768px) ${Math.ceil(room[1] * scale)}vw, ${Math.ceil(room[0] * scale)}vw`;
  return (
    <span data-cut={cut || undefined} className={cn("t1r-bay", className)}>
      <span aria-hidden="true" className="t1r-rod" />
      <span className="t1r-peg">
        <Hung name={name} image={image} sizes={sizes(cut ? CUT : 1)} alt={alt} first={first} waits={!first} />
        {children}
      </span>
      {worn && (
        <span className="t1r-peg t1r-worn">
          <Hung name="" image={worn} sizes={sizes(1)} waits />
        </span>
      )}
    </span>
  );
}
