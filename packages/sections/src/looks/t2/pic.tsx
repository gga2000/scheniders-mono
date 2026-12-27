// A photo box of the t2 looks. `cut` sits a product shot on the tile's own
// colour (a white background melts into it); `lift` takes the white ground off
// instead, so a pattern behind never shows through the product (it needs one
// <LiftFilter/> on the page); `fill` covers the box.
//
// Only our own example photos are cut out for that. A shop's photo has a
// ground of its own, so `cut` and `lift` let it cover its box, in its true
// colours; the caller gives it a box worth covering (`isCutOut`).

import Image from "next/image";
import { isOptimizableImageHost } from "../../helpers/image";
import { NameLetter } from "../../helpers/name-letter";
import { StoreLink } from "../../helpers/store-context";
import { cn } from "../../helpers/utils";

const MODES = {
  cut: "object-contain mix-blend-multiply",
  lift: "object-contain [filter:url(#t2-lift)]",
  fill: "object-cover",
} as const;

export const isCutOut = (src: string | null | undefined): boolean => (src ?? "").includes("/example-products/looks/t2_");

/** Our example products take 86% of their square photo both ways; one that
 *  lies wide takes less of its height. */
const LYING: Record<string, number> = { "t2_livery/roofbox": 0.44, "t2_livery/bulbs": 0.44, "t2_livery/holder": 0.62 };
export const heightInPhoto = (src: string): number => Object.entries(LYING).find(([photo]) => src.includes(photo))?.[1] ?? 0.86;

/** Near-white turns clear, everything darker stays solid and takes the page's
 *  own light, so a photo's soft shadow belongs to the ground it falls on. */
export function LiftFilter() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter id="t2-lift" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -4 -4 -4 11.6 0" result="shape" />
        <feFlood style={{ floodColor: "var(--bk-surface)" }} result="ground" />
        <feBlend mode="multiply" in="SourceGraphic" in2="ground" result="toned" />
        <feComposite operator="in" in="toned" in2="shape" />
      </filter>
    </svg>
  );
}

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
      className={cn(MODES[mode], className, mode !== "fill" && !isCutOut(src) && "object-cover object-center p-0 mix-blend-normal [filter:none] lg:p-0")}
    />
  );
}

/** Makes a card's photo open the product where the name's own link stops at
 *  the words. The name says it once for screen readers and the Tab key. */
export function PhotoLink({ href }: { href: string }) {
  return <StoreLink href={href} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />;
}
