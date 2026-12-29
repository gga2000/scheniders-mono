"use client";

// =====================================================================
// pdp_gallery — look "stage": the photo at the head of the row
// =====================================================================
// The photo of a colour the shopper picks comes in over the one that stands
// there, and that one goes only when it is covered: on a slow line the frame
// stood empty for as long as the new photo took. The small photo on the
// colour's own tile is on the phone already, so the new colour shows at the
// tap and turns sharp when the large photo has come. One that never comes
// leaves the old one standing.
// =====================================================================

import { useState } from "react";
import { cn } from "./helpers/utils";
import { COLOUR_TILE_SIZES } from "./helpers/variant-axes";
import { WholePhoto } from "./helpers/whole-photo";
import { STAGE, WipeStyle } from "./pdp_gallery.parts";

const FILL = "absolute inset-0 block";

interface ColourPhotoProps {
  src: string;
  alt: string;
  /** The one on its tile stands in for it until it has come. */
  smallFirst: boolean;
  onReady: () => void;
}

function ColourPhoto({ src, alt, smallFirst, onReady }: ColourPhotoProps) {
  const [sharp, setSharp] = useState(false);
  const small = smallFirst && !sharp;
  return (
    <>
      {small && <WholePhoto src={src} alt="" sizes={COLOUR_TILE_SIZES} crop={STAGE.crop} priority onReady={onReady} />}
      <span className={cn(FILL, small && "invisible")}>
        <WholePhoto
          src={src}
          alt={alt}
          {...STAGE}
          priority
          onReady={() => {
            setSharp(true);
            onReady();
          }}
        />
      </span>
    </>
  );
}

interface Head {
  /** The photo that stands there. */
  shown: string;
  /** The one it comes in over, until that is covered. */
  under: string | null;
}

export function LeadPhoto({ src, alt }: { src: string; alt: string }) {
  const [first] = useState(src);
  const [{ shown, under }, setHead] = useState<Head>({ shown: src, under: null });
  // Asked again with every drawing: one picked a second time has long come.
  const come = (photo: string) =>
    setHead((head) => (photo === src && photo !== head.shown ? { shown: photo, under: head.shown } : head));
  const photos = [...new Set([under, shown, src])].filter((photo) => photo !== null);

  return (
    <>
      {under !== null && <WipeStyle />}
      {photos.map((photo) => (
        <span
          key={photo}
          onAnimationEnd={photo === shown ? () => setHead({ shown, under: null }) : undefined}
          className={cn(
            FILL,
            photo === shown ? under !== null && "bk-colour-wipe" : photo === under ? "bk-colour-out" : "invisible",
          )}
        >
          <ColourPhoto src={photo} alt={alt} smallFirst={photo !== first} onReady={() => come(photo)} />
        </span>
      ))}
    </>
  );
}
