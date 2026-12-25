// =====================================================================
// The Boxes product card, shelf heading and department lid
// =====================================================================
// Each piece stands on its own box: the photo (a plate behind it unless it
// is cut out), the lid's edge a hair
// wider than the box, then the box end printed with the
// name, the price and the real sizes. The label's lines come from the
// product's variants only; a piece without sizes shows its colours, and a
// piece with neither keeps a shorter label.
// =====================================================================

import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { chromeString } from "../../../helpers/chrome-strings";
import { CardClip } from "../../../helpers/clip-mark";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { souqString } from "../../../helpers/souq-strings";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import type { LookCardProps } from "../../types";
import { isCutOut } from "../cutout";
import { ColourChips, gridTone, labelFacts, Price, SizeRow, type BoxTone } from "./box-parts";
import { pieceCount } from "./strings";

const FACE: Record<BoxTone, string> = { dark: "bg-bk-primary text-bk-on-primary", blue: "bg-bk-accent text-bk-on-accent" };
/** The lid catches the light: the box's own colour, one step up. */
const LID: Record<BoxTone, string> = {
  dark: "bg-[color-mix(in_srgb,var(--bk-primary)_86%,var(--bk-surface))]",
  blue: "bg-[color-mix(in_srgb,var(--bk-accent)_78%,var(--bk-surface-alt))]",
};

export function BoxCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = labelFacts(product, locale);
  const tone = gridTone(index);
  const cut = isCutOut(product.image_url);
  const low = !f.soldOut && lowStockThreshold != null && f.left <= lowStockThreshold;
  const note = f.soldOut ? souqString("sold_out", locale) : low ? souqString("left", locale, { count: f.left }) : null;
  return (
    <article data-box-card={tone} className="h-full px-[3px]">
      <StoreLink
        href={f.href}
        aria-label={f.name}
        className="group flex h-full flex-col rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bk-ink"
      >
        <span className={cn("relative block aspect-[1/0.8]", !cut && "overflow-hidden rounded-t-[3px] bg-[color-mix(in_srgb,var(--bk-surface)_88%,var(--bk-ink))]")}>
          {product.image_url && (
            <Image
              src={product.image_url}
              alt={f.name}
              fill
              priority={priority}
              sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1599px) 280px, 18vw"
              unoptimized={!isOptimizableImageHost(product.image_url)}
              className={cn(
                "transition-transform duration-500 ease-out motion-reduce:transform-none motion-reduce:transition-none",
                cut ? "translate-y-[3.6%] object-contain object-bottom group-hover:translate-y-[1%]" : "object-cover group-hover:-translate-y-1",
                f.soldOut && "opacity-60 grayscale",
              )}
            />
          )}
          <CardClip product={product} locale={locale} />
        </span>
        <span
          className={cn(
            "relative z-[1] -mx-[3px] block h-3 rounded-[2px] shadow-[0_2px_3px_rgb(0_0_0/0.28)] transition-transform duration-300 ease-out group-hover:-rotate-[1.4deg] group-hover:-translate-y-[3px] group-active:-rotate-[1.4deg] motion-reduce:transform-none motion-reduce:transition-none",
            readsRtl(locale) ? "origin-right" : "origin-left",
            LID[tone],
          )}
        />
        <span className={cn("flex flex-1 flex-col rounded-b-[3px] bg-[linear-gradient(rgb(0_0_0/0.22),transparent_7px)] shadow-[0_12px_12px_-11px_rgb(0_0_0/0.5)]", FACE[tone])}>
          <span className="flex flex-1 flex-col px-2.5 pb-3 pt-3 lg:px-4 lg:pb-4 lg:pt-4">
            <span data-i18n-field className="line-clamp-2 font-bk-body pb-0.5 text-[14px] font-semibold leading-[1.6] lg:text-[16px]">
              {f.name}
            </span>
            <span className="mt-auto flex items-baseline justify-between gap-2 pt-1.5">
              <Price facts={f} className="text-[19px] leading-none lg:text-[22px]" />
              {f.sizes.length > 0 && !note && f.colours.length > 1 && <ColourChips colours={f.colours} />}
              {note && (
                <span data-stock-tag={f.soldOut ? "sold_out" : "low"} className="whitespace-nowrap font-bk-body rounded-[2px] bg-bk-surface-alt px-1.5 py-0.5 text-[11.5px] font-bold text-bk-danger">
                  {note}
                </span>
              )}
            </span>
            {(f.sizes.length > 0 || f.colours.length > 0) && (
              <span className="mt-2 flex min-h-[26px] items-end border-t border-current/30 pt-1.5">
                {f.sizes.length > 0 ? (
                  <SizeRow sizes={f.sizes} className="w-full gap-x-1 text-[12px] [&_s]:text-current [&_s]:decoration-current [&_s]:opacity-60 font-semibold leading-[1.35] lg:gap-x-2 lg:text-[15px]" />
                ) : (
                  <span className="flex min-w-0 items-center gap-1.5 font-bk-body text-[12px] font-medium">
                    <ColourChips colours={f.colours} />
                    <span className="truncate">{f.colours.map((c) => c.label).join("، ")}</span>
                  </span>
                )}
              </span>
            )}
          </span>
        </span>
      </StoreLink>
    </article>
  );
}

export function BoxHeading({ heading, subheading, eyebrow, locale }: { heading: string; subheading: string; eyebrow: string; locale: LocaleCode }) {
  return (
    <header className={cn("mb-6 text-bk-ink lg:mb-9", readsRtl(locale) && "[direction:rtl]")}>
      {/* The small line only stands in for a missing subheading. */}
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="font-bk-display text-[34px] font-bold leading-[1.3] text-balance lg:text-[52px]">
          {heading}
        </h2>
      )}
      {(subheading || eyebrow) && (
        <p data-i18n-field={subheading ? "subheading_i18n" : "eyebrow_i18n"} className="mt-1.5 max-w-prose font-bk-body text-[15px] leading-relaxed text-bk-ink-soft lg:text-[17px]">
          {subheading || eyebrow}
        </p>
      )}
    </header>
  );
}

/** A department opens under its own lid: the name across it, the count on a label. */
export function BoxCategoryHead({ ctx, count }: { ctx: SectionRenderContext; count: number }) {
  const category = ctx.category;
  if (!category) return null;
  const locale = ctx.runtime.locale;
  return (
    <header className={cn("mb-7 text-bk-ink", readsRtl(locale) && "[direction:rtl]")}>
      <StoreLink href="/" className="mb-1 inline-flex min-h-11 items-center font-bk-body text-sm font-semibold underline decoration-1 underline-offset-4">
        {chromeString("home", locale)}
      </StoreLink>
      <div className="rounded-[3px] bg-bk-accent text-bk-on-accent shadow-[0_10px_14px_-10px_rgb(0_0_0/0.45)]">
        <div className="flex items-end justify-between gap-4 px-4 pb-5 pt-9 lg:px-8 lg:pb-8 lg:pt-16">
          <h1 className="min-w-0 font-bk-display text-[42px] font-bold leading-[1.3] text-balance [overflow-wrap:anywhere] lg:text-[76px]">
            {category.name}
          </h1>
          <span className="shrink-0 rounded-[2px] bg-bk-surface-alt px-3 py-1.5 font-bk-display text-[15px] font-semibold tabular-nums text-bk-ink lg:text-lg">
            {pieceCount(count, locale)}
          </span>
        </div>
        <div aria-hidden="true" className="h-3.5 rounded-b-[3px] bg-[color-mix(in_srgb,var(--bk-accent)_80%,var(--bk-ink))] lg:h-5" />
      </div>
      {category.description && (
        <p className="mt-3 max-w-prose font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{category.description}</p>
      )}
    </header>
  );
}
