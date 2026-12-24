// The pieces every part of the look is made of: the rail, a photo hung on
// it, and an empty hanger. No hooks, so server and client code both use it.

import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";
import { cn } from "../../../helpers/utils";
import { railCrop, railPhoto } from "./photo";
import { RAIL_CSS } from "./styles";

export function RailStyle() {
  return (
    <style href="bk-t1-rail-parts" precedence="bk-sections">
      {RAIL_CSS}
    </style>
  );
}

export function RailLine({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("ra-rail block", className)} />;
}

/** The hanger's curl over the rail, down to a photographed hanger's wire. */
function Hook({ x }: { x: string }) {
  return (
    <svg aria-hidden="true" className="ra-wire" width="14" height="26" viewBox="0 0 14 26" style={{ left: x, bottom: "calc(100% - 3px)", marginLeft: -9 }}>
      <path d="M9 26V9.5A4 4 0 1 0 1.6 11" />
    </svg>
  );
}

/** A clip hanger for a photo that has no rail of its own. */
function ClipHanger() {
  return (
    <svg aria-hidden="true" className="ra-wire z-10" width="112" height="62" viewBox="0 0 112 62" style={{ left: "50%", top: -23, marginLeft: -56 }}>
      <path d="M56 33V9.5A4 4 0 1 0 48.6 11M56 33 14 47H98Z" />
      <path d="M14 45V59M98 45V59" strokeWidth="6" strokeLinecap="butt" />
    </svg>
  );
}

/** A bare wire hanger: what fills the rail where there is no garment. */
export function BareHanger() {
  return (
    <svg aria-hidden="true" className="ra-wire" width="120" height="70" viewBox="0 0 120 70" style={{ left: "50%", top: -23, marginLeft: -60 }}>
      <path d="M60 32V9.5A4 4 0 1 0 52.6 11M60 32C40 34 20 54 6 60c-5 3-4 7 2 7h104c6 0 7-4 2-7C100 54 80 34 60 32Z" />
    </svg>
  );
}

/**
 * A product photo hanging from the rail above it. `ratio` is the width over
 * height of a photo taken on a rail, `clipRatio` of any other; the second
 * hangs a little lower, on its drawn hanger.
 */
export function HungPhoto({
  src,
  alt,
  ratio,
  clipRatio,
  sizes,
  priority = false,
  eager = false,
  faded = false,
  children,
}: {
  src: string | null | undefined;
  alt: string;
  ratio: number;
  clipRatio: number;
  sizes: string;
  priority?: boolean;
  eager?: boolean;
  faded?: boolean;
  children?: React.ReactNode;
}) {
  const own = railPhoto(src);
  const crop = own ? railCrop(own, ratio) : null;
  return (
    <span className={cn("ra-hang", !crop && "ra-clip")}>
      {crop ? crop.hooks.map((x) => <Hook key={x} x={x} />) : <ClipHanger />}
      <span className="ra-frame" data-cut={own ? "" : undefined} style={{ aspectRatio: crop ? ratio : clipRatio }}>
        {src && (
          <span className="absolute inset-x-0" style={crop ? crop.box : { top: 0, height: "100%" }}>
            <Image
              src={src}
              alt={alt}
              fill
              priority={priority}
              loading={priority ? undefined : eager ? "eager" : "lazy"}
              sizes={sizes}
              unoptimized={!isOptimizableImageHost(src)}
              draggable={false}
              className={cn("object-cover", faded && "opacity-50")}
            />
          </span>
        )}
        {children}
      </span>
    </span>
  );
}
