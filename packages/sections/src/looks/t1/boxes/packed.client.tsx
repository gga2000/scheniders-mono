"use client";

import Image from "next/image";
import { useBoughtPhotos } from "../../../helpers/bought-photos";
import { isOptimizableImageHost } from "../../../helpers/image";

/** More pieces side by side are too small to recognise. */
const MOST = 4;

/** What is in the order, standing on the lid of its parcel. A picture only:
 *  the summary beside it names every piece. */
export function Packed() {
  const photos = useBoughtPhotos().slice(0, MOST);
  if (photos.length === 0) return null;
  return (
    <div aria-hidden="true" data-packed={photos.length}>
      {photos.map((src) => (
        <span key={src}>
          <Image src={src} alt="" fill sizes={`(min-width:1024px) ${photos.length === 1 ? 44 : 30}vw, ${photos.length === 1 ? 60 : 48}vw`} loading="eager" unoptimized={!isOptimizableImageHost(src)} />
        </span>
      ))}
    </div>
  );
}
