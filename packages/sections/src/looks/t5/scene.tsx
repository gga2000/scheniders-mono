// The photos a t5 scene is made of: one that fills it, and the pieces cut
// from the same picture that lie over it. Each has a tall version for phones
// and a wide one for computers; only the one that shows is downloaded.
// Server-safe.

import type { CSSProperties } from "react";
import { getImageProps } from "next/image";
import { isOptimizableImageHost } from "../../helpers/image";

/** From this width on, a scene takes its computer layout, unless it says otherwise. */
const WIDE = "(min-width:760px)";

const FILL: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };

function sourceOf(src: string, sizes: string) {
  const { props } = getImageProps({ src, alt: "", width: 1200, height: 1200, sizes, unoptimized: !isOptimizableImageHost(src) });
  return { src: props.src, srcSet: props.srcSet, sizes: props.srcSet ? sizes : undefined };
}

interface ArtProps {
  tall: string;
  /** Left out, the tall photo serves computers too. */
  wide?: string;
  /** When the wide photo takes over. */
  when?: string;
  /** The part of the screen's width it takes, in vw: on a phone, on a computer. */
  vw?: readonly [phone: number, computer: number];
  className?: string;
  style?: CSSProperties;
  /** Part of the first screen: fetched ahead of everything else. */
  eager?: boolean;
}

/** A piece of a scene. Its place comes from the scene's own CSS. */
export function Art({ tall, wide, when = WIDE, vw = [100, 100], className, style, eager = false }: ArtProps) {
  const computer = wide && wide !== tall ? sourceOf(wide, `${vw[1]}vw`) : null;
  const phone = sourceOf(tall, computer ? `${vw[0]}vw` : `${when} ${vw[1]}vw, ${vw[0]}vw`);
  return (
    <picture>
      {computer && <source media={when} srcSet={computer.srcSet ?? computer.src} sizes={computer.sizes} />}
      <img
        {...phone}
        alt=""
        draggable={false}
        className={className}
        style={style}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
      />
    </picture>
  );
}

/** One photo that fills its section. */
export function Scene(props: Omit<ArtProps, "style">) {
  return <Art {...props} style={FILL} />;
}

/** The photos of one look, beside its example products. */
export const photosOf = (lookId: string) => (name: string) => `/example-products/looks/${lookId}/${name}.webp`;

/** A photo the merchant put in the place of ours; empty while it is ours. */
export const ownPhoto = (url: string | undefined): string => {
  const src = url?.trim() ?? "";
  return src.startsWith("/example-products/") ? "" : src;
};
