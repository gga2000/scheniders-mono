"use client";

// Client half of `occasion_picker`. The document is LTR in every locale:
// in Arabic the tiles, the row and each card take a right-to-left
// direction, so the first gift sits on the right and the rest of the row
// scrolls in from the left (a reversed row would hide them).

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { GiftOccasionId, LocaleCode } from "@scheniders/shared";
import { useGiftFlow } from "./helpers/gift-flow-store";
import type { GiftItem } from "./helpers/gift-items";
import { giftString } from "./helpers/gift-strings";
import { formatPriceParts } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { StoreLink } from "./helpers/store-context";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";

export interface OccasionTile {
  id: GiftOccasionId;
  label: string;
  image: string | null;
}

/** The cards slide in when a tap narrows the row; reduced motion skips it. */
const CSS = `
@keyframes bk-gift-in{from{opacity:0;transform:translateX(var(--bk-gift-from,-30px)) scale(.94)}}
@keyframes bk-gift-sway{50%{transform:rotate(-2deg)}}
@media (prefers-reduced-motion:no-preference){
[data-gift-enter]{animation:bk-gift-in .55s cubic-bezier(.34,1.56,.64,1) both;animation-delay:var(--bk-gift-delay,0ms)}
.bk-gift-sway{animation:bk-gift-sway 6s ease-in-out infinite;transform-origin:50% 100%}
}
`;

function HeartIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[17px] flex-none" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );
}

function ArrowIcon({ rtl }: { rtl: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn("size-[17px] flex-none", rtl && "rotate-180")} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Price({ amount, locale }: { amount: number; locale: LocaleCode }) {
  const p = formatPriceParts(amount, locale);
  return (
    <b dir="ltr" className="whitespace-nowrap font-bk-body text-base font-bold tabular-nums text-bk-ink [unicode-bidi:isolate]">
      {p.amount}
      <small className="ms-1 text-[0.72em] font-medium">{p.currency}</small>
    </b>
  );
}

function GiftCard({
  item,
  index,
  entering,
  occasion,
  locale,
}: {
  item: GiftItem;
  index: number;
  entering: boolean;
  occasion: GiftOccasionId | null;
  locale: LocaleCode;
}) {
  const flowOnPage = useGiftFlow((s) => s.mounted > 0) && !item.soldByVariant;
  const open = useGiftFlow((s) => s.open);
  const rtl = readsRtl(locale);
  const label = giftString("give_it", locale);
  const buttonClass = cn(
    "inline-flex h-[42px] flex-none items-center gap-1.5 rounded-full px-4 font-bk-body text-sm font-semibold",
    PRESSABLE,
  );
  const buttonStyle = { backgroundColor: "var(--bk-ink, #2b2233)", color: "var(--bk-surface, #fcf8f5)" };

  return (
    <article
      data-gift-card={item.id}
      data-sold-out={item.soldOut ? "true" : undefined}
      data-gift-enter={entering ? "" : undefined}
      // A phone swipes a row of cards; a wide screen lays them out in a grid.
      className={cn(
        "w-[236px] flex-none snap-start p-3.5 md:w-auto",
        rtl ? "text-right [direction:rtl]" : "text-left",
        item.soldOut && "opacity-60",
      )}
      style={{
        // Every other card on the blush tint, as the concept alternates them.
        backgroundColor: index % 2 === 0 ? "var(--bk-surface-alt, #f1e9f5)" : "var(--bk-primary-soft, #f9e4e6)",
        borderRadius: "var(--bk-radius-card, 2rem)",
        ["--bk-gift-delay" as string]: `${index * 70}ms`,
        ["--bk-gift-from" as string]: rtl ? "30px" : "-30px",
      }}
    >
      <StoreLink href={item.href} tabIndex={-1} aria-hidden className="relative block h-[230px]">
        {item.image && (
          <Image
            src={item.image}
            alt=""
            fill
            sizes="236px"
            unoptimized={!isOptimizableImageHost(item.image)}
            className="bk-gift-sway object-contain drop-shadow-[0_18px_14px_rgba(43,34,51,0.22)]"
            style={{ animationDelay: `-${index * 1.3}s` }}
          />
        )}
      </StoreLink>
      <StoreLink href={item.href} data-i18n-field className="mt-1.5 block font-bk-display text-xl font-semibold leading-snug text-bk-ink">
        {item.name}
      </StoreLink>
      {item.line && (
        <span data-i18n-field className="line-clamp-2 block font-bk-body text-[12.5px] leading-relaxed text-bk-ink-soft">
          {item.line}
        </span>
      )}
      <span className="mt-2.5 flex items-center justify-between gap-2">
        <Price amount={item.price} locale={locale} />
        {item.soldOut ? (
          <span className="font-bk-body text-sm font-semibold text-bk-ink-soft">{giftString("sold_out", locale)}</span>
        ) : flowOnPage ? (
          <button
            type="button"
            data-gift-open={item.id}
            aria-label={giftString("give_name", locale, { name: item.name })}
            onClick={() => open(item.id, occasion)}
            className={buttonClass}
            style={buttonStyle}
          >
            <HeartIcon />
            {label}
          </button>
        ) : (
          <StoreLink
            href={item.href}
            data-gift-open={item.id}
            aria-label={giftString("give_name", locale, { name: item.name })}
            className={buttonClass}
            style={buttonStyle}
          >
            <HeartIcon />
            {label}
          </StoreLink>
        )}
      </span>
    </article>
  );
}

export function OccasionPickerClient({
  heading,
  tiles,
  items,
  limit,
  more,
  locale,
}: {
  heading: string;
  tiles: OccasionTile[];
  /** Every gift the row can show, in stock first. */
  items: GiftItem[];
  /** How many show before a tile is tapped. */
  limit: number;
  /** The store has more gifts than that: a way on to all of them. */
  more: boolean;
  locale: LocaleCode;
}) {
  const [picked, setPicked] = useState<GiftOccasionId | null>(null);
  // Bumped on every tap so the cards remount and play their entrance again.
  const [round, setRound] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const rtl = readsRtl(locale);

  const tile = tiles.find((t) => t.id === picked) ?? null;
  // A tapped occasion shows every gift that fits it, so the count above
  // the row is the row; untapped, the first `limit`.
  const shown = tile ? items.filter((i) => i.occasions.includes(tile.id)) : items.slice(0, limit);

  useEffect(() => {
    // A narrowed row starts at its first card, on the reading edge: the
    // row reads in the page's direction, where 0 is that edge.
    const rail = railRef.current;
    if (!rail || round === 0) return;
    rail.scrollLeft = 0;
  }, [round]);

  const pick = (id: GiftOccasionId) => {
    setPicked((cur) => (cur === id ? null : id));
    setRound((r) => r + 1);
  };

  const count = tile
    ? shown.length === 1
      ? giftString("fit_one", locale, { occasion: tile.label })
      : giftString("fit_count", locale, { n: shown.length, occasion: tile.label })
    : giftString("all_gifts", locale);

  return (
    // The content box on a wide screen: the heading, the tiles and the
    // gifts share one edge.
    <section id="occasion" data-occasion-picker className={cn("scroll-mt-24 px-[18px] pt-9", rtl && "[direction:rtl]")}>
      <style href="bk-occasion-picker" precedence="bk-sections">
        {CSS}
      </style>
      <div className="mx-auto max-w-6xl">
        {heading && <h2 className="font-bk-display text-[28px] font-bold leading-normal text-bk-ink text-balance">{heading}</h2>}
        {tiles.length > 0 && (
          // Top-aligned: a name on two lines must not lift its photo above the others.
          <div data-occasion-tiles className="mt-3.5 flex flex-wrap items-start gap-2 sm:gap-4">
            {tiles.map((t) => {
              const on = picked === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-occasion={t.id}
                  aria-pressed={on}
                  onClick={() => pick(t.id)}
                  // Four to a row on a phone, as the concept lays them out.
                  className="w-[calc((100%-1.5rem)/4)] min-w-0 text-center font-bk-body text-[12.5px] font-semibold leading-normal sm:w-20"
                  style={{ color: on ? "var(--bk-primary, #6f4aa8)" : "var(--bk-ink, #2b2233)" }}
                >
                  <span
                    className="mx-auto mb-1.5 block size-[74px] rounded-full p-[3px] transition-[box-shadow,transform] duration-300 motion-reduce:transition-none"
                    style={{
                      boxShadow: on ? "inset 0 0 0 2.5px var(--bk-primary, #6f4aa8)" : "inset 0 0 0 2px transparent",
                      transform: on ? "scale(1.06)" : undefined,
                    }}
                  >
                    <span className="relative block size-full overflow-hidden rounded-full bg-bk-surface-alt">
                      {t.image && (
                        <Image src={t.image} alt="" fill sizes="74px" unoptimized={!isOptimizableImageHost(t.image)} className="object-cover" />
                      )}
                    </span>
                  </span>
                  <span data-i18n-field className="block">
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <p data-occasion-count aria-live="polite" className="mt-1 font-bk-body text-[12.5px] text-bk-ink-soft">
          {count}
        </p>
        <div
          ref={railRef}
          data-gift-rail
          className="-mx-[18px] mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-[18px] px-[18px] pb-2.5 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-4"
        >
          {shown.map((item, i) => (
            <GiftCard key={`${round}-${item.id}`} item={item} index={i} entering={round > 0} occasion={picked} locale={locale} />
          ))}
        </div>
        {!tile && more && (
          <div className="mt-3 flex justify-center">
            <StoreLink
              href="/products"
              data-gift-see-all
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-bk-body text-sm font-semibold text-bk-ink", PRESSABLE)}
              style={{ backgroundColor: "var(--bk-surface-alt, #f1e9f5)" }}
            >
              {giftString("see_all", locale)}
              <ArrowIcon rtl={rtl} />
            </StoreLink>
          </div>
        )}
      </div>
    </section>
  );
}
