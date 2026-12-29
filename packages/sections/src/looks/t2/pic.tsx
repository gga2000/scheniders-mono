// A photo box of the t2 looks. `cut` stands a product on the tile's own
// ground; `fill` covers the box.
//
// Only our own example products are cut out for that. A shop's photo has a
// ground of its own, so `cut` lets it cover its box; the caller gives it a box
// worth covering (`isCutOut`).

import Image from "next/image";
import { isOptimizableImageHost } from "../../helpers/image";
import { NameLetter } from "../../helpers/name-letter";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";

const MODES = {
  cut: "object-contain",
  fill: "object-cover",
} as const;

/** The box of a shop's own photo on a tile: as near to an upright phone photo
 *  (3:4) as to a square one. Each gives up 13% and covers it. */
export const OWN_BOX = "aspect-[13/15]";

export const isCutOut = (src: string | null | undefined): boolean => (src ?? "").includes("/example-products/looks/t2_");

export function Pic({
  src,
  alt,
  sizes,
  mode = "cut",
  priority = false,
  name,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  mode?: keyof typeof MODES;
  priority?: boolean;
  /** The product's name: its first letter stands in for a missing photo. */
  name?: string;
  className?: string;
}) {
  if (!src) return name ? <NameLetter name={name} /> : null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      priority={priority}
      sizes={sizes}
      unoptimized={!isOptimizableImageHost(src)}
      className={cn(MODES[mode], className, mode !== "fill" && !isCutOut(src) && "object-cover object-center p-0 lg:p-0")}
    />
  );
}

/** Makes a card's photo open the product where the name's own link stops at
 *  the words. The name says it once for screen readers and the Tab key. */
export function PhotoLink({ href }: { href: string }) {
  return <StoreLink href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />;
}
