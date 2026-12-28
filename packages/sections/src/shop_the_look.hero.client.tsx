"use client";

// =====================================================================
// shop_the_look — "hero" layout (Showroom room hero)
// =====================================================================
// One room photo across the top of the page with a slow zoom, the
// headline rising in word by word over a soft shade at the photo's top,
// the glowing dots on the pieces, and a one-line hint at the bottom.
// Tapping a dot swaps the hint for a glass card with the piece, its price
// and a button to its page. Without a photo it is the headline alone on
// the page's sand colour.
//
// The photo covers a phone-tall or screen-wide box, so it is cut to fit:
// the cut keeps the dotted pieces in view and each dot sits where its
// piece lands (helpers/cover-crop). The dots ride the same slow zoom as
// the photo, so they never slide off their piece while it settles.
// =====================================================================

import Image from "next/image";
import { useMemo, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { useCoverCrop } from "./helpers/cover-crop";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl, wordsRunRtl } from "./helpers/reading";
import { MaterialIcon } from "./helpers/primitives";
import { showroomString } from "./helpers/showroom-strings";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";
import type { LookSpot } from "./shop_the_look.client";

const CSS = `
@keyframes bk-room-rise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@keyframes bk-room-zoom{from{transform:scale(1.12)}to{transform:none}}
@keyframes bk-room-pulse{0%{box-shadow:0 0 0 0 rgb(255 255 255 / .75)}70%{box-shadow:0 0 0 16px rgb(255 255 255 / 0)}100%{box-shadow:0 0 0 0 rgb(255 255 255 / 0)}}
[data-room-hero] span[data-rise]{display:inline-block;unicode-bidi:plaintext;opacity:0;animation:bk-room-rise 1s cubic-bezier(.22,.9,.24,1) forwards;animation-delay:calc(var(--i,0) * 110ms + 150ms)}
[data-room-hero] [data-zoom]{animation:bk-room-zoom 18s ease-out both}
[data-room-hero] .bk-room-dot{animation:bk-room-pulse 2.2s infinite}
@media (prefers-reduced-motion:reduce){[data-room-hero] span[data-rise]{opacity:1;animation:none}[data-room-hero] [data-zoom],[data-room-hero] .bk-room-dot{animation:none}}
`;

export function RoomHero({
  image,
  title,
  hint,
  spots,
  locale,
}: {
  image: string | null;
  title: string;
  hint: string;
  spots: LookSpot[];
  locale: LocaleCode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const spot = spots.find((s) => s.id === open) ?? null;
  const words = title.split(/\s+/).filter(Boolean);
  // The document is LTR in every locale: rows that carry Arabic take the
  // reading direction. The headline is a row of words (each rises on its
  // own), so it flows from the reading edge as a wrapping flex row;
  // inline-block words would be bidi-neutral and fall back to
  // left-to-right order.
  const rtl = readsRtl(locale);
  const points = useMemo(() => spots.map((s) => ({ x: s.x, y: s.y })), [spots]);
  const { box, onPhotoLoad, crop } = useCoverCrop(points);

  return (
    <section
      data-room-hero
      data-shop-the-look
      className={cn("relative isolate overflow-hidden rounded-b-[2.4rem] bg-bk-surface-alt", !image && "pb-bk-lg")}
      style={image ? { height: "min(700px, 84svh)", minHeight: "520px" } : undefined}
    >
      <style href="bk-room-hero" precedence="bk-sections">
        {CSS}
      </style>
      {image && (
        <div ref={box} aria-hidden className="absolute inset-0 -z-10">
          <span data-zoom className="absolute inset-0 block">
            <Image
              src={image}
              alt=""
              fill
              priority
              sizes="100vw"
              unoptimized={!isOptimizableImageHost(image)}
              onLoad={onPhotoLoad}
              className="object-cover"
              style={crop ? { objectPosition: crop.objectPosition } : undefined}
            />
          </span>
          <span
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, color-mix(in srgb, var(--bk-ink) 44%, transparent) 0, transparent 36%, transparent 60%, color-mix(in srgb, var(--bk-ink) 52%, transparent) 100%)",
            }}
          />
        </div>
      )}
      {title && (
        <div className="px-[22px] md:px-4">
          <h1
            className={cn(
              "mx-auto flex max-w-6xl flex-wrap gap-x-[0.27em] font-bk-display text-[40px] font-bold leading-[1.3] md:text-5xl",
              wordsRunRtl(title, locale) && "[direction:rtl]",
              image ? "pt-14 text-bk-surface [text-shadow:0_2px_20px_rgb(0_0_0/0.3)]" : "pt-10 text-bk-ink",
            )}
          >
            {words.map((w, i) => (
              <span key={i} data-rise style={{ "--i": i } as CSSProperties}>
                {w}
              </span>
            ))}
          </h1>
        </div>
      )}
      {image && spots.length > 0 && (
        // The same slow zoom as the photo, so each dot stays on its piece.
        <div data-zoom className="pointer-events-none absolute inset-0">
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
                aria-label={showroomString("spot", locale, { name: s.name })}
                aria-hidden={at ? undefined : true}
                tabIndex={at ? undefined : -1}
                onClick={() => setOpen((o) => (o === s.id ? null : s.id))}
                // Placed by the photo's own left/top, the same in either direction.
                className={cn(
                  "absolute flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-500 motion-reduce:transition-none",
                  at ? "pointer-events-auto" : "opacity-0",
                )}
                style={{ left: `${(at ?? s).x}%`, top: `${(at ?? s).y}%` }}
              >
                <span
                  className={cn(
                    "block size-[18px] rounded-full border-[3px] border-bk-surface transition-transform duration-bk-fast",
                    open === s.id ? "scale-125 bg-bk-primary" : "bk-room-dot bg-bk-surface/60",
                  )}
                />
              </button>
            );
          })}
        </div>
      )}
      {image && spot ? (
        <div className="absolute inset-x-4 bottom-4">
          <div
            data-look-card
            className={cn(
              "mx-auto flex max-w-md items-center gap-3 rounded-[1.6rem] p-2 shadow-bk-card backdrop-blur-xl",
              // The card reads from the reader's side: photo, name and
              // price, then the arrow onward.
              rtl && "[direction:rtl]",
            )}
            style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface) 80%, transparent)" }}
          >
            {spot.image && (
              <span className="relative block size-16 shrink-0 overflow-hidden rounded-[1.1rem] bg-bk-surface-alt">
                <Image src={spot.image} alt="" fill sizes="64px" unoptimized={!isOptimizableImageHost(spot.image)} className="object-contain p-1" />
              </span>
            )}
            <span className="min-w-0 flex-1 font-bk-body text-sm text-bk-ink">
              <b className="block truncate font-bk-display text-base font-bold">{spot.name}</b>
              <bdi className="block tabular-nums text-bk-ink-soft">{spot.price}</bdi>
            </span>
            <StoreLink
              href={spot.href}
              aria-label={showroomString("see_piece", locale)}
              className={cn("grid size-12 shrink-0 place-items-center rounded-full bg-bk-primary text-bk-on-primary", PRESSABLE)}
            >
              <MaterialIcon name="arrow_back" className={cn("text-xl", !rtl && "rotate-180")} />
            </StoreLink>
          </div>
        </div>
      ) : (
        image &&
        hint && (
          <div className="absolute inset-x-0 bottom-7 px-[22px] md:px-4">
            <p
              data-room-hint
              className={cn(
                "mx-auto flex max-w-6xl items-center gap-2.5 font-bk-body text-sm font-medium text-bk-surface",
                rtl && "[direction:rtl]",
              )}
            >
              <span aria-hidden className="block size-2.5 shrink-0 rounded-full bg-bk-surface shadow-[0_0_0_5px_color-mix(in_srgb,var(--bk-surface)_35%,transparent)]" />
              {hint}
            </p>
          </div>
        )
      )}
    </section>
  );
}
