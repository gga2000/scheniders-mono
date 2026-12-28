// A product at its real size, `--cm` pixels to the centimetre. Our cut-out
// photos stand on their own, and so does a machine that can be cut out of the
// shop's own photo. Any other photo has a ground of its own: it is mounted on
// an enamel panel exactly as big as the piece, which fills it.

import { cn } from "../../../helpers/utils";
import { isCutOut, Pic } from "../pic";
import { PiecePhoto } from "./piece_photo.lazy";
import { cm, TALL_FROM_CM } from "./room";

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
        <PiecePhoto src={src} shape={width / height} machine={height >= TALL_FROM_CM} sizes={sizes} />
      )}
    </span>
  );
}
