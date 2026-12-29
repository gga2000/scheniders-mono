// A piece as it lies in this shop: our cut-outs straight on the ground with
// their own shadow, any other photo as a round gold locket, and a piece
// without a photo as a gold plate with its name engraved.

import Image from "next/image";
import { Fit, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { isCutOut } from "../cutout";

/** Letters in one line of an engraved name. */
const PLATE_LINE = 7;

interface LyingProps {
  name: string;
  image: string;
  sizes: string;
  /** Named here, when nothing beside it says the name. */
  alt?: string;
  first?: boolean;
}

export function Lying({ name, image, sizes, alt = "", first }: LyingProps) {
  if (!image)
    return (
      <span className="t1l-lies t1l-plate font-bk-display">
        {posterLines(name, PLATE_LINE, 3).map((line, i) => (
          <Fit key={i} text={line} ghost />
        ))}
      </span>
    );
  return (
    <span className="t1l-lies" data-cut={isCutOut(image) || undefined}>
      <span>
        <Image src={image} alt={alt} fill draggable={false} loading="eager" fetchPriority={first ? "high" : undefined} sizes={sizes} unoptimized={!isOptimizableImageHost(image)} />
      </span>
    </span>
  );
}
