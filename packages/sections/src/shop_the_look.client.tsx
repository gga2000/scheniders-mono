"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { boutiqueString, lookPieces } from "./helpers/boutique-strings";
import { useCoverCrop } from "./helpers/cover-crop";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

export interface LookSpot {
  id: string;
  x: number;
  y: number;
  name: string;
  price: string;
  image: string | null;
  href: string;
}

const CSS = `
@keyframes bk-look-pulse{0%{box-shadow:0 0 0 0 rgb(255 255 255 / .7)}70%{box-shadow:0 0 0 14px rgb(255 255 255 / 0)}100%{box-shadow:0 0 0 0 rgb(255 255 255 / 0)}}
.bk-look-dot{animation:bk-look-pulse 2s infinite}
@media (prefers-reduced-motion:reduce){.bk-look-dot{animation:none}}
`;

export function ShopTheLookClient({
  image,
  spots,
  heading,
  hint,
  total,
  locale,
}: {
  image: string;
  spots: LookSpot[];
  heading: string;
  hint: string;
  total: string | null;
  locale: LocaleCode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const spot = spots.find((s) => s.id === open) ?? null;
  // The dots are the photo's own left and top; the 4:5 box cuts a photo of
  // another shape, so each dot is placed where its point lands after the
  // cut (and the cut keeps the dots in view). Hidden until measured.
  const points = useMemo(() => spots.map((s) => ({ x: s.x, y: s.y })), [spots]);
  const { box, onPhotoLoad, crop } = useCoverCrop(points);

  return (
    <section data-shop-the-look className="px-4 py-bk-lg">
      <style href="bk-shop-the-look" precedence="bk-sections">
        {CSS}
      </style>
      {/* One column on a wide screen (a 4:5 photo the width of the page
          ran past a screen and a half), read from the reader's side: the
          document is LTR in every locale, so the column takes the reading
          direction. */}
      <div data-look-column className={cn("mx-auto max-w-xl", readsRtl(locale) && "[direction:rtl]")}>
        {(heading || hint) && (
          <div className="mb-bk-sm flex items-baseline justify-between gap-3">
            {heading && <h2 className="font-bk-display text-2xl font-bold text-bk-ink">{heading}</h2>}
            {hint && <span className="font-bk-body text-sm text-bk-ink-soft">{hint}</span>}
          </div>
        )}
        <div
          ref={box}
          className="relative aspect-[4/5] overflow-hidden"
          style={{ borderRadius: "var(--bk-radius-card, 1.75rem)", backgroundColor: "var(--bk-surface-alt, #e9e7e1)" }}
        >
          <Image
            src={image}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, 576px"
            unoptimized={!isOptimizableImageHost(image)}
            onLoad={onPhotoLoad}
            className="object-cover"
            style={crop ? { objectPosition: crop.objectPosition } : undefined}
          />
          {spots.map((s, i) => {
            const at = crop ? crop.points[i] : undefined;
            // The cut left this piece out of the photo: no dot pointing at nothing.
            if (at === null) return null;
            return (
              <button
                key={s.id}
                type="button"
                data-look-spot={s.id}
                aria-pressed={open === s.id}
                aria-label={boutiqueString("spot", locale, { name: s.name })}
                aria-hidden={at ? undefined : true}
                tabIndex={at ? undefined : -1}
                onClick={() => setOpen((o) => (o === s.id ? null : s.id))}
                // Placed by the photo's own left/top, the same in either direction.
                className={cn(
                  "absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-500 motion-reduce:transition-none",
                  !at && "pointer-events-none opacity-0",
                )}
                style={{ left: `${(at ?? s).x}%`, top: `${(at ?? s).y}%` }}
              >
                <span
                  className={cn("block h-4 w-4 rounded-full border-2", open !== s.id && "bk-look-dot")}
                  style={{
                    borderColor: "var(--bk-surface-alt, #ffffff)",
                    backgroundColor: open === s.id ? "var(--bk-primary, #1f4d3a)" : "rgb(255 255 255 / 0.6)",
                  }}
                />
              </button>
            );
          })}
          {spot && (
            <div
              data-look-card
              className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[1.25rem] p-2 pe-3 backdrop-blur-md"
              style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface, #ffffff) 82%, transparent)" }}
            >
              {spot.image && (
                <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                  <Image src={spot.image} alt="" fill sizes="56px" unoptimized={!isOptimizableImageHost(spot.image)} className="object-cover" />
                </span>
              )}
              <p className="min-w-0 flex-1 font-bk-body text-sm text-bk-ink">
                <b data-i18n-field className="block truncate font-semibold">
                  {spot.name}
                </b>
                <bdi className="tabular-nums">{spot.price}</bdi>
              </p>
              <StoreLink
                href={spot.href}
                className={cn("inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-bk-body text-sm font-semibold", PRESSABLE)}
                style={{ backgroundColor: "var(--bk-primary, #1f4d3a)", color: "var(--bk-on-primary, #ffffff)" }}
              >
                {boutiqueString("see_piece", locale)}
              </StoreLink>
            </div>
          )}
        </div>
        {total && (
          <p className="mt-bk-sm flex items-baseline justify-between font-bk-body text-sm text-bk-ink-soft">
            <span data-i18n-field>{lookPieces(spots.length, locale)}</span>
            <bdi className="font-bk-display text-lg font-bold tabular-nums text-bk-ink">{total}</bdi>
          </p>
        )}
      </div>
    </section>
  );
}
