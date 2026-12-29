// A product at its real size, `--cm` pixels to the centimetre. Our cut-out
// photos stand on their own. A shop's photo has a ground of its own: it is
// mounted whole on an enamel panel exactly as big as the piece.

import { WholePhoto } from "../../../helpers/whole-photo";
import { cn } from "../../../helpers/utils";
import { isCutOut, Pic } from "../pic";

/** So many centimetres of the drawing, as a CSS length. */
export const cm = (n: number) => `calc(var(--cm) * ${n})`;

/** From this height a piece stands on the floor, not on a cupboard. */
export const TALL_FROM_CM = 60;

export function Piece({ src, width, height, sizes, className }: { src: string; width: number; height: number; sizes: string; className?: string }) {
  const cut = isCutOut(src);
  return (
    <span className={cn("relative block", !cut && "en-panel", className)} style={{ width: cm(width), height: cm(height) }}>
      {cut ? <Pic src={src} alt="" sizes={sizes} className="object-bottom" /> : <WholePhoto src={src} alt="" sizes={sizes} />}
    </span>
  );
}
