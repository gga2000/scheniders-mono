"use client";

// A whole photo in a box of another shape. Nothing is cut off, and there are
// no bars beside it: the photo's own colours, blurred, carry on to the edges
// of the box, and the photo melts into them. For photos a shop took itself,
// which come in every shape and with a ground of their own.
//
// It goes in a `relative overflow-hidden` box, like a `fill` image.

import Image from "next/image";
import { useState } from "react";
import { isOptimizableImageHost } from "./image";
import { cn } from "./utils";

/** A photo this close to the box's shape covers it: what is cut is a sliver. */
const NEAR = 0.06;
/** The part of the photo that melts, at each of its two free edges. */
const MELT = 0.1;

/**
 * The mask that melts the photo's two free edges, from the two shapes (width
 * over height); null when the photo fills the box.
 */
export function meltMask(photo: number, box: number): string | null {
  const share = photo > box ? box / photo : photo / box;
  if (!(share < 1 - NEAR)) return null;
  const pc = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const at = (1 - share) / 2;
  const solid = at + share * MELT;
  return `linear-gradient(${photo > box ? "to bottom" : "to right"},transparent ${pc(at)},#000 ${pc(solid)},#000 ${pc(1 - solid)},transparent ${pc(1 - at)})`;
}

export function WholePhoto({ src, alt, sizes, priority = false, className }: { src: string; alt: string; sizes: string; priority?: boolean; className?: string }) {
  // Undefined until the photo is measured: it shows whole from the start, and what surrounds it fades in.
  const [mask, setMask] = useState<string | null>();
  const measure = (img: HTMLImageElement) => {
    if (img.naturalHeight > 0 && img.clientHeight > 0) setMask(meltMask(img.naturalWidth / img.naturalHeight, img.clientWidth / img.clientHeight));
  };
  const unoptimized = !isOptimizableImageHost(src);
  return (
    <>
      {mask && (
        <Image src={src} alt="" aria-hidden fill sizes="64px" unoptimized={unoptimized} className="scale-125 object-cover blur-xl transition-opacity duration-500 starting:opacity-0 motion-reduce:transition-none" />
      )}
      <Image
        // A photo that came before this code did fires no load event any more.
        ref={(img) => {
          if (img?.complete) measure(img);
        }}
        onLoad={(e) => measure(e.currentTarget)}
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized={unoptimized}
        className={cn(mask === null ? "object-cover" : "object-contain", className)}
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      />
    </>
  );
}
