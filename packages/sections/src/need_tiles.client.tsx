"use client";

import type { LocaleCode } from "@scheniders/shared";
import { CATALOG_GRID_SELECTOR, useCatalogQuery, type CatalogNeed } from "./helpers/catalog-query";
import { MaterialIcon } from "./helpers/primitives";
import { beautyString } from "./helpers/beauty-strings";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";

export interface NeedTile {
  need: CatalogNeed;
  sub: string;
  icon: string;
  /** Background colour: a tint, never the accent. */
  tint: string;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function NeedTilesClient({
  tiles,
  heading,
  locale,
}: {
  tiles: NeedTile[];
  heading: string;
  locale: LocaleCode;
}) {
  const need = useCatalogQuery((s) => s.need);
  const setNeed = useCatalogQuery((s) => s.setNeed);
  const rtl = readsRtl(locale);

  const pick = (tile: NeedTile) => {
    const next = need?.id === tile.need.id ? null : tile.need;
    setNeed(next);
    // Bring the narrowed grid up so the shopper sees what the tap did.
    if (next) {
      const grid = document.querySelector<HTMLElement>(CATALOG_GRID_SELECTOR);
      grid?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  };

  return (
    <div data-need-tiles className="px-bk-md py-bk-sm">
      {/* The catalogue's own width, and in Arabic its own direction: the
          heading and the first tile start on the right, «امسحي» sits at the
          far end, like the grid they narrow. */}
      <div className={cn("mx-auto max-w-6xl", rtl && "[direction:rtl]")}>
        <div className="mb-bk-xs flex min-h-11 items-center justify-between gap-bk-sm">
          {heading && <h2 className="font-bk-display text-xl font-black text-bk-ink text-balance">{heading}</h2>}
          {need && (
            <button
              type="button"
              data-need-clear
              onClick={() => setNeed(null)}
              className={cn("inline-flex min-h-11 items-center gap-1 px-2 font-bk-body text-sm font-bold text-bk-ink underline underline-offset-4", PRESSABLE)}
            >
              {beautyString("clear_need", locale)}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-bk-xs sm:grid-cols-4">
          {tiles.map((tile, i) => {
            const on = need?.id === tile.need.id;
            // An odd last tile fills its row on a phone instead of leaving a hole.
            const wide = tiles.length % 2 === 1 && i === tiles.length - 1;
            return (
              <button
                key={tile.need.id}
                type="button"
                data-need-tile={tile.need.id}
                aria-pressed={on}
                onClick={() => pick(tile)}
                className={cn(
                  // `start` is the reading side here: the box above sets
                  // the direction.
                  "flex min-h-[5.5rem] flex-col items-start gap-1 p-bk-sm",
                  rtl ? "text-right" : "text-left",
                  wide && "col-span-2 sm:col-span-1",
                  PRESSABLE,
                )}
                style={{
                  backgroundColor: tile.tint,
                  color: "var(--bk-ink, #2b1f23)",
                  borderRadius: "var(--bk-radius-card, 1.75rem)",
                  boxShadow: on ? "inset 0 0 0 2px var(--bk-ink, #2b1f23)" : undefined,
                }}
              >
                <span className="flex w-full items-center justify-between">
                  <MaterialIcon name={tile.icon} className="text-2xl" />
                  {on && <MaterialIcon name="check_circle" className="text-xl" />}
                </span>
                <span data-i18n-field className="font-bk-display text-base font-black leading-tight">
                  {tile.need.label}
                </span>
                {tile.sub && (
                  <span data-i18n-field className="font-bk-body text-xs leading-snug">
                    {tile.sub}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
