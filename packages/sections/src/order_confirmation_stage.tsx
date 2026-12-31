// =====================================================================
// The thank-you page's opening in a look's dress (looks/order-pages)
// =====================================================================
// The thanks as a poster and, standing in front of it, what was just
// ordered: the photos the shopper saw in the cart, from the note the
// checkout leaves in their own browser. An order opened anywhere else has no
// such note, and the parcel stands there instead.
// =====================================================================

import Image from "next/image";
import type { ReactNode } from "react";
import { BoughtPhotos } from "./helpers/bought-photos";
import { Poster } from "./helpers/fit";
import { isOptimizableImageHost } from "./helpers/image";
import { tileSizes } from "./helpers/soft-commerce";

/** More than four pieces side by side are too small to recognise. */
const MOST_PIECES = 4;

export function ThanksStage({
  heading,
  field,
  photos,
  otherwise,
  scene,
  titleShape,
}: {
  heading: string;
  /** `data-i18n-field` of the heading. */
  field: string;
  /** One photo for each piece of the order that has one. */
  photos: string[];
  /** What stands there when no piece has a photo. */
  otherwise: ReactNode;
  /** What a look puts around them. */
  scene?: ReactNode;
  /** `LookPack.titleShapes`. */
  titleShape?: number;
}) {
  const shown = photos.slice(0, MOST_PIECES);
  return (
    <div data-order-stage="">
      <h1 data-i18n-field={field} className="font-bk-display">
        <Poster text={heading} perLine={8} shape={titleShape} />
      </h1>
      {shown.length > 0 ? (
        <div data-thanks-pieces={shown.length}>
          {shown.map((src) => (
            <span key={src}>
              {/* Decoration: the receipt names every piece. */}
              <Image src={src} alt="" fill sizes={tileSizes(shown.length)} unoptimized={!isOptimizableImageHost(src)} className="object-cover" />
            </span>
          ))}
        </div>
      ) : (
        <div data-order-parcel="">{otherwise}</div>
      )}
      {scene && <BoughtPhotos value={photos}>{scene}</BoughtPhotos>}
    </div>
  );
}
