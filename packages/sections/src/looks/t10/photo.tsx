// The photos of a room, through the store's image service: every one is a
// tall 9:16 picture of the same room. Server-safe.

import type { CSSProperties } from "react";
import { getImageProps } from "next/image";
import { isOptimizableImageHost } from "../../helpers/image";
import { COLUMN } from "./unit";

/** What the column shows of a photo when the camera has moved in. */
const CLOSE = "(min-width:430px) 576px, 134vw";

export function sourceOf(src: string, sizes: string) {
  const { props } = getImageProps({ src, alt: "", width: 1080, height: 1920, sizes, unoptimized: !isOptimizableImageHost(src) });
  return { src: props.src, srcSet: props.srcSet, sizes: props.srcSet ? sizes : undefined };
}

/** A few pixels of the photo: enough for the colours along its edges. */
const tinyOf = (src: string): string => getImageProps({ src, alt: "", width: 64, height: 114, unoptimized: !isOptimizableImageHost(src) }).props.src;

/** A room's photo carried on to both sides of it, where the screen is wider than the photo (./journey.styles). */
export function Wings({ src }: { src: string }) {
  const edge = { "--edge": `url(${JSON.stringify(tinyOf(src))})` } as CSSProperties;
  return (
    <>
      <i className="rh-wing rh-wing-l" style={edge} />
      <i className="rh-wing rh-wing-r" style={edge} />
    </>
  );
}

interface PhotoProps {
  src: string;
  sizes?: string;
  alt?: string;
  /** Part of the first screen: fetched ahead of everything else. */
  eager?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Moves a little against the scroll (./motion). */
  drifts?: boolean;
}

export function Photo({ src, sizes = COLUMN, alt = "", eager = false, className, style, drifts = false }: PhotoProps) {
  return (
    <img
      {...sourceOf(src, sizes)}
      alt={alt}
      draggable={false}
      className={className}
      style={style}
      data-rh-drift={drifts ? "" : undefined}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
    />
  );
}

/** A photo that waits: ./motion gives it its address once the first screen is
 *  drawn, so it never races the photo the shopper is looking at. */
export function LatePhoto({ src, sizes = CLOSE, className }: { src: string; sizes?: string; className?: string }) {
  const source = sourceOf(src, sizes);
  return <img alt="" draggable={false} className={className} data-rh-src={source.src} data-rh-srcset={source.srcSet} data-rh-sizes={source.sizes} decoding="async" />;
}
