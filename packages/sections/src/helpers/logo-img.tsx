import { getImageProps } from "next/image";
import { isOptimizableImageHost } from "./image";

/**
 * The shop's small round logo, in every header and footer. One 128 px file for
 * all of them, sharp at 44 px on a 3x phone.
 *
 * Deliberately without a `srcset`: React builds the header and footer of the
 * next page more than once while it waits for the middle, and Chromium never
 * lets go of a picture with a `srcset` that was built but not shown, nor of the
 * whole header or footer around it.
 */
export function LogoImg({ src, className }: { src: string; className: string }) {
  const url = isOptimizableImageHost(src) ? getImageProps({ src, alt: "", width: 64, height: 64 }).props.src : src;
  // eslint-disable-next-line @next/next/no-img-element -- the resized address comes from next/image; its component always adds a srcset
  return <img src={url} alt="" width={64} height={64} loading="lazy" decoding="async" className={className} />;
}
