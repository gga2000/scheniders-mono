// One stretch of the rail with one piece on it: what every card, sheet and
// empty bag of the look is made of. Stretches that stand side by side make one
// rail. Its width is the measure of everything in it.

import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { Hung } from "./hung";

interface BayProps {
  name: string;
  image: string;
  /** Widths of the stretch at each screen, as an image's `sizes` lists them:
   *  [phones, computers], in vw. */
  room: readonly [number, number];
  /** Named here, when nothing beside it says the name. */
  alt?: string;
  first?: boolean;
  className?: string;
}

/** A garment's photo is wider than its stretch, a print a little narrower. */
const CUT = 1.2;
const PRINT = 0.85;

export function Bay({ name, image, room, alt, first, className }: BayProps) {
  const [phone, wide] = room.map((w) => Math.ceil(w * (isCutOut(image) ? CUT : PRINT)));
  return (
    <span className={cn("t1r-bay", className)}>
      <span aria-hidden="true" className="t1r-rod" />
      <span className="t1r-peg">
        <Hung name={name} image={image} sizes={`(min-width:1024px) ${wide}vw, ${phone}vw`} alt={alt} first={first} waits={!first} />
      </span>
    </span>
  );
}
