"use client";

import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { StoreLink } from "../../../helpers/store-context";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, t2String } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Piece } from "./piece";
import { cm, CUPBOARD_CM, END_CM, TALL_FROM_CM, WORKTOP_CM } from "./room";

export interface FitItem {
  id: string;
  name: string;
  href: string;
  /** Already written out in the shopper's language. */
  price: string;
  image: string;
  width: number;
  height: number;
}

const TEXT = {
  unit: { ar: "سم", en: "cm", ku: "سم" },
  width: { ar: "عرض المكان بالسنتيمتر", en: "Width of the space in centimetres", ku: "پانی شوێنەکە بە سانتیمەتر" },
  none: { ar: "ماكو شي يدخل بهالعرض", en: "Nothing fits this width", ku: "هیچ شتێک جێی نابێتەوە" },
} as const;

/** Cupboards that have closed up stand side against side, their worktops as one. */
const CLOSED = -END_CM;

/** The narrowest and the widest space the thumb can set, in centimetres: from a
 *  little under the narrowest piece to a little over the widest one, and never
 *  so close together that there is nothing to move. */
const REACH = 40;
export function spaceRange(items: readonly Pick<FitItem, "width">[]): { least: number; most: number } {
  const widths = items.map((i) => i.width);
  const most = Math.max(10 + REACH, Math.ceil(Math.max(...widths) / 5) * 5 + 10);
  return { least: Math.max(10, Math.min(most - REACH, Math.floor(Math.min(...widths) / 5) * 5 - 5)), most };
}

/** How long the thumb rests before the large photo of a piece is asked for (ms). On the way there its button's small one does. */
const REST = 250;

export function FitFinderClient({ items, locale, heading, sub }: { items: FitItem[]; locale: LocaleCode; heading: string; sub: string }) {
  const { least, most } = spaceRange(items);
  const [space, setSpace] = useState(Math.min(most, Math.ceil(items[0].width) + 4));
  const [picked, setPicked] = useState<string | null>(null);
  const [sharp, setSharp] = useState<string | undefined>(items[0].id);
  const rowRef = useRef<HTMLUListElement | null>(null);
  const say = (k: keyof typeof TEXT) => TEXT[k][locale] ?? TEXT[k].ar;
  const fits = items.filter((i) => i.width <= space);
  const shown = fits.find((i) => i.id === picked) ?? fits[0];
  const named = shown ?? items[items.length - 1];
  useEffect(() => {
    const rest = setTimeout(() => setSharp(shown?.id), REST);
    return () => clearTimeout(rest);
  }, [shown?.id]);
  /** The small ones stand on the worktop, once the cupboards have closed up. */
  const onTop = shown !== undefined && shown.height < TALL_FROM_CM;
  const view = Math.min(230, Math.max(...items.map((i) => i.height + (i.height < TALL_FROM_CM ? CUPBOARD_CM : 0))) + 14);

  return (
    <section
      className={cn(
        "en-kitchen mt-16 overflow-hidden bg-bk-surface-alt pt-12 text-bk-ink lg:mt-28 lg:grid lg:grid-cols-[minmax(400px,1fr)_1.7fr] lg:grid-rows-[1fr_auto_auto_1fr] lg:pt-0 lg:[--cm:min(4.1px,.46svh)]",
        flow(locale),
      )}
    >
      <div className="px-4 text-center lg:row-start-2 lg:px-12">
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[40px] font-bold leading-[1.4] text-bk-primary-text lg:text-[60px]">
            {heading}
          </h2>
        )}
        {sub && (
          <p data-i18n-field="subheading_i18n" className="text-balance font-bk-body text-[16px] leading-relaxed lg:text-lg">
            {sub}
          </p>
        )}
        <label className="mx-auto mt-4 block max-w-md">
          <span className="sr-only">{say("width")}</span>
          <output className="block font-bk-display text-[64px] font-bold leading-[1.25] tabular-nums text-bk-primary-text lg:text-[104px]">
            <bdi>{space}</bdi> <span className="font-bk-body text-[20px] font-medium">{say("unit")}</span>
          </output>
          <input
            type="range"
            min={least}
            max={most}
            value={space}
            onChange={(e) => {
              setSpace(Number(e.target.value));
              setPicked(null);
              // The one that stands there now is the first of the row.
              if (rowRef.current) rowRef.current.scrollLeft = 0;
            }}
            className="en-range h-12 w-full cursor-pointer"
            style={{ ["--at" as string]: `${((space - least) / (most - least)) * 100}%`, ["--to" as string]: readsRtl(locale) ? "left" : "right" }}
          />
        </label>
      </div>
      <div
        className="en-fit mt-4 [--sun:64%] [direction:ltr] lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:mt-0 lg:self-end"
        style={{ ["--view" as string]: view, ["--gap" as string]: onTop ? CLOSED : space }}
      >
        <div className="en-tiles" aria-hidden="true" />
        <span className="en-shade" aria-hidden="true" />
        <span className="en-run" data-side="left" aria-hidden="true" />
        <span className="en-run" data-side="right" aria-hidden="true" />
        <div className="en-ground" aria-hidden="true" />
        <span className="en-tape" aria-hidden="true" style={{ width: cm(space), bottom: onTop ? `calc(var(--floor) + ${cm(CUPBOARD_CM - 7.8)})` : "calc(var(--floor) - 27px)" }} />
        {/* All of them stand there from the start, so the kitchen is never empty while the thumb moves. */}
        {items.map((i) => (
          <StoreLink
            key={i.id}
            href={i.href}
            aria-label={i.name}
            className={cn("absolute inset-x-0 mx-auto block w-fit", i.id === shown?.id ? "motion-safe:animate-[en-put_.3s_ease-out]" : "invisible")}
            style={{ bottom: i.height < TALL_FROM_CM ? `calc(var(--floor) + ${cm(WORKTOP_CM)})` : "var(--floor)" }}
          >
            <Piece src={i.image} width={i.width} height={i.height} sizes={i.id === sharp ? "360px" : "72px"} />
          </StoreLink>
        ))}
      </div>
      {/* While nothing fits, what stood here keeps its place, so the page does not move under the thumb. */}
      <div className="relative bg-bk-surface py-6 lg:row-start-3 lg:bg-transparent lg:px-6 lg:pt-3">
        <div className={cn(!shown && "invisible")}>
          {items.length > 1 && (
            <ul ref={rowRef} className="mb-4 flex min-h-[72px] gap-2.5 overflow-x-auto px-4 [scrollbar-width:none] lg:min-h-16 lg:flex-wrap lg:justify-center lg:px-0">
              {fits.map((i) => (
                <li key={i.id} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={i.id === shown?.id}
                    aria-label={i.name}
                    onClick={() => setPicked(i.id)}
                    className={cn("relative block h-[72px] w-[72px] rounded-full bg-bk-surface lg:h-16 lg:w-16", i.id === shown?.id ? "shadow-[inset_0_0_0_3px_var(--bk-primary)]" : "shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--bk-ink)_25%,transparent)]")}
                  >
                    <span className={cn("absolute", isCutOut(i.image) ? "inset-[15px]" : "inset-[6px] overflow-hidden rounded-full")}>
                      <Pic src={i.image} alt="" sizes="72px" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <StoreLink href={named.href} className="mx-auto flex w-fit max-w-full items-center gap-4 px-4">
            <span className="min-w-0">
              <span className="block truncate font-bk-body text-[17px] font-semibold">{named.name}</span>
              <span className="block font-bk-display text-[24px] font-bold leading-[1.4] tabular-nums text-bk-primary-text">
                <bdi>{named.price}</bdi>
              </span>
            </span>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-bk-primary text-bk-on-primary" title={t2String("open", locale)}>
              <T2Icon name={locale === "en" ? "forward" : "back"} />
            </span>
          </StoreLink>
        </div>
        {!shown && <p className="absolute inset-0 grid place-items-center px-4 text-center font-bk-body text-[17px] font-medium">{say("none")}</p>}
      </div>
    </section>
  );
}
