// A piece as it hangs in this shop. Our own example photos already hang from
// their brass hanger, cut out; any other photo is a print on the clips of one,
// and a piece without a photo is a paper card with its name.
// The box it hangs in has the width `--w` (`--pw` for a print).

import Image from "next/image";
import { FitLines, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { isCutOut } from "../cutout";

/** Letters in one line of a name on a card. */
const CARD_LINE = 7;

interface HungProps {
  name: string;
  image: string;
  sizes: string;
  /** Named here, when nothing beside it says the name. */
  alt?: string;
  first?: boolean;
  /** It moves on a rail with others, in the shade of the ones before it. */
  dims?: boolean;
  /** Down the page: its photo waits until it comes near. */
  waits?: boolean;
}

export function Hung({ name, image, sizes, alt = "", first, dims, waits }: HungProps) {
  const photo = {
    src: image,
    fill: true,
    sizes,
    draggable: false,
    loading: waits ? "lazy" : "eager",
    // On a rail the sharper file takes the place of the first one while it is
    // looked at. Read on the side, it would leave its hanger empty for a moment.
    decoding: dims ? "sync" : "async",
    unoptimized: !isOptimizableImageHost(image),
  } as const;
  if (isCutOut(image))
    return (
      <span data-hung="cut" className="t1r-hung">
        <Image {...photo} alt={alt} fetchPriority={first ? "high" : undefined} />
        {dims && <Image {...photo} alt="" data-dim="" className="t1r-dim" />}
      </span>
    );
  return (
    <span data-hung={image ? "print" : "card"} className="t1r-hung">
      <span className="t1r-print">
        {image ? (
          <Image {...photo} alt={alt} fetchPriority={first ? "high" : undefined} />
        ) : (
          <span className="t1r-named font-bk-display">
            <FitLines lines={posterLines(name, CARD_LINE, 4)} ghost />
          </span>
        )}
        {dims && <i data-dim="" className="t1r-dim" />}
      </span>
      <i aria-hidden="true" className="t1r-clip" />
    </span>
  );
}
