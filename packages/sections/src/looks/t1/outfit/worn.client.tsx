"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { useBoughtPhotos } from "../../../helpers/bought-photos";
import { isOptimizableImageHost } from "../../../helpers/image";
import { dress } from "./worn";

const photo = (src: string, sizes: string) =>
  ({ src, alt: "", width: 900, height: 900, sizes, loading: "eager", unoptimized: !isOptimizableImageHost(src) }) as const;

/** Of the photos that cannot be dressed, as many as stay large side by side. */
const MOST_PRINTS = 5;

/** What is in the bag, worn. A picture only: the list beside it names every
 *  piece. */
export function Worn() {
  const photos = useBoughtPhotos();
  if (photos.length === 0) return null;
  const dressed = dress(photos);
  if (!dressed) {
    const prints = photos.slice(0, MOST_PRINTS);
    return (
      <div aria-hidden="true" data-worn="prints" data-count={prints.length}>
        {prints.map((src) => (
          <Image key={src} {...photo(src, prints.length === 1 ? "(min-width:1024px) 66vw, 100vw" : "(min-width:1024px) 36vw, 60vw")} />
        ))}
      </div>
    );
  }
  const { outfits, high } = dressed;
  return (
    <div aria-hidden="true" data-worn="figure" data-count={outfits.length} data-tall={high > 1 || undefined} style={{ "--n": outfits.length, "--high": high } as CSSProperties}>
      <div>
        {outfits.map((pieces) => (
          <span key={pieces[0]?.photo}>
            {pieces.map(({ photo: src, place, size, at }) => (
              <Image key={src} {...photo(src, "(min-width:1024px) 36vw, 60vw")} data-place={place} style={{ "--k": size, "--at": at } as CSSProperties} />
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}
