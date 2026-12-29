// One patch of the pitch, seen from above, with one piece lying on it: what
// every card, sheet and empty bag of the look is made of. Our own example
// photos are cut out and lie there as they are; any other photo is a board
// with a white rim, and a piece without a photo is a board with its name.

import type { ReactNode } from "react";
import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cn } from "../../../helpers/utils";
import { isWideCutOut } from "../cutout";
import { Named } from "./named";
import { holdOf } from "./spots";

interface PatchProps {
  name: string;
  image: string;
  /** Widths of the patch at each screen, as an image's `sizes` lists them:
   *  [phones, computers], in vw. */
  room: readonly [number, number];
  /** The photo's own `sizes`, on a page that knows them better. */
  sizes?: string;
  /** The same piece worn or in use: what lies beside it on a wide patch, and
   *  what a mouse brings to a narrow one. */
  worn?: string | null;
  /** Named here, when nothing beside it says the name. */
  alt?: string;
  first?: boolean;
  className?: string;
  /** What lies over the photo, inside its rim: the product's clip. */
  children?: ReactNode;
}

/** A tall photo that fills half of a wide patch is this much wider than it. */
const FILLS = 1.5;

export function Patch({ name, image, room, sizes: own, worn, alt = "", first, className, children }: PatchProps) {
  const sizes = (scale: number) => own ?? `(min-width:768px) ${room[1]}vw, ${room[0] * scale}vw`;
  return (
    <span data-cut={holdOf(image)} data-lying={isWideCutOut(image) || undefined} className={cn("t1k-patch", className)}>
      <span className="t1k-laid">
        {image ? (
          <Image
            src={image}
            alt={alt}
            fill
            sizes={sizes(1)}
            draggable={false}
            loading={first ? "eager" : "lazy"}
            fetchPriority={first ? "high" : undefined}
            unoptimized={!isOptimizableImageHost(image)}
          />
        ) : (
          <Named name={name} />
        )}
        {children}
      </span>
      {worn && (
        <span className="t1k-used">
          <Image src={worn} alt="" fill sizes={sizes(FILLS)} draggable={false} loading="lazy" unoptimized={!isOptimizableImageHost(worn)} />
        </span>
      )}
    </span>
  );
}
