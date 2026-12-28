// A product at its real size, `--cm` pixels to the centimetre. Our cut-out
// photos stand on their own. A shop's photo has a ground of its own: it is
// mounted whole on an enamel panel exactly as big as the piece.

import { WholePhoto } from "../../../helpers/whole-photo";
import { cn } from "../../../helpers/utils";
import { isCutOut, Pic } from "../pic";
import { cm } from "./room";

export function Piece({ src, width, height, sizes, className }: { src: string; width: number; height: number; sizes: string; className?: string }) {
  const cut = isCutOut(src);
  return (
    <span className={cn("relative block", !cut && "en-panel", className)} style={{ width: cm(width), height: cm(height) }}>
      {cut ? (
        // The photo keeps room for the piece's own shadow: a twentieth at each side, a twenty-fifth under it.
        <span className="absolute -inset-x-[5.56%] -bottom-[4.17%] top-0">
          <Pic src={src} alt="" sizes={sizes} className="object-bottom" />
        </span>
      ) : (
        <WholePhoto src={src} alt="" sizes={sizes} />
      )}
    </span>
  );
}
