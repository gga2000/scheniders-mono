// A sideways row of small product cards: photo, name, price. One quiet look
// for the ads shelf, the products seen lately and the near matches of an
// empty search, so none of them outweighs the page's own product grid.
// It starts on the reading side: from the right for Arabic and Kurdish.

import type { CSSProperties } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { speaker, type Voice } from "@scheniders/shared/voice";
import type { Product } from "../types";
import { findingString } from "./finding-strings";
import { formatPrice, formatPriceParts } from "./format";
import { isOptimizableImageHost } from "./image";
import { cardName } from "./product-name";
import { readingRowClass, readingTextClass } from "./reading";
import { StoreLink } from "./store-context";
import { cn, PRESSABLE } from "./utils";

const productHref = (p: Product): string => `/products/${encodeURIComponent(p.slug ?? p.id)}`;

function Photo({ product, locale, sizes, className }: { product: Product; locale: LocaleCode; sizes: string; className: string }) {
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden", className)}
      style={{ backgroundColor: "var(--bk-surface-alt, #f7f4ee)" }}
    >
      {product.image_url ? (
        <Image
          src={product.image_url}
          alt=""
          fill
          sizes={sizes}
          unoptimized={!isOptimizableImageHost(product.image_url)}
          className="object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center p-1 text-center font-bk-body text-[11px] text-bk-ink-soft">
          {findingString("noPhoto", locale)}
        </span>
      )}
    </div>
  );
}

function Price({ product, locale, className }: { product: Product; locale: LocaleCode; className?: string }) {
  const was = product.compare_at_price;
  return (
    <span
      className={cn("flex flex-wrap items-baseline gap-x-1.5 font-bk-body tabular-nums", readingRowClass(locale), className)}
      // What a look sizes the price by, where three share a phone's width.
      style={{ "--chars": formatPriceParts(product.price, locale).amount.length } as CSSProperties}
    >
      <bdi className="font-bold text-bk-ink">{formatPrice(product.price, locale)}</bdi>
      {was != null && was > product.price ? (
        <s className="text-[11px] text-bk-ink-soft"><bdi>{formatPrice(was, locale)}</bdi></s>
      ) : null}
    </span>
  );
}

const CARD_STYLE = {
  backgroundColor: "var(--bk-surface, #ffffff)",
  border: "1px solid var(--bk-divider, rgb(26 26 26 / 0.12))",
  borderRadius: "var(--bk-radius-card, 1rem)",
} as const;

export function ProductStrip({
  products,
  locale,
  size = "md",
  layout = "shelf",
  sizes,
  voice,
}: {
  products: readonly Product[];
  locale: LocaleCode;
  /** How the shop says the app's lines (@scheniders/shared/voice). */
  voice?: Voice;
  /** "sm" for a reminder of what was seen, "md" for a shelf to shop from. */
  size?: "sm" | "md";
  /** "shelf" scrolls sideways out over the page's 16px gutter. "row" is for
   *  up to three products inside something else: they share its width. */
  layout?: "shelf" | "row";
  /** The photos' `sizes`, where a look shows them larger. */
  sizes?: string;
}) {
  // One product fills the row instead of leaving most of it empty.
  if (products.length === 1) {
    const [product] = products;
    return (
      <StoreLink
        href={productHref(product)}
        className={cn("flex items-center gap-3 overflow-hidden p-2 md:max-w-md", readingRowClass(locale), locale !== "en" && "ml-auto", PRESSABLE)}
        style={CARD_STYLE}
      >
        <Photo product={product} locale={locale} sizes="96px" className={cn("rounded-[calc(var(--bk-radius-card,1rem)*0.6)]", size === "sm" ? "size-16" : "size-24")} />
        <span className={cn("min-w-0 flex-1", readingTextClass(locale))}>
          <span dir="auto" className="line-clamp-2 font-bk-body text-[15px] font-bold leading-snug text-bk-ink">{cardName(product)}</span>
          <Price product={product} locale={locale} className="mt-1 text-[15px]" />
        </span>
        <span
          className="shrink-0 px-4 py-2 font-bk-body text-sm font-bold"
          style={{
            backgroundColor: "var(--bk-ink, #1a1a1a)",
            color: "var(--bk-surface, #ffffff)",
            borderRadius: "var(--bk-radius-pill, 9999px)",
          }}
        >
          {speaker(voice)(findingString("view", locale))}
        </span>
      </StoreLink>
    );
  }
  const row = layout === "row";
  return (
    <ul
      className={cn(
        "flex gap-2.5",
        !row && "-mx-4 snap-x overflow-x-auto scroll-px-4 px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        readingRowClass(locale),
      )}
    >
      {products.map((product) => (
        <li key={product.id} className={cn("shrink-0 snap-start", row ? "w-[calc((100%-1.25rem)/3)]" : size === "sm" ? "w-[6.5rem]" : "w-[9rem] md:w-[11rem]")}>
          <StoreLink href={productHref(product)} className={cn("flex h-full flex-col overflow-hidden", PRESSABLE)} style={CARD_STYLE}>
            <Photo product={product} locale={locale} sizes={sizes ?? (row ? "(min-width: 768px) 220px, 33vw" : size === "sm" ? "104px" : "(min-width: 768px) 176px, 144px")} className="aspect-square w-full" />
            <span className={cn("flex flex-1 flex-col justify-between gap-1 p-2", readingTextClass(locale))}>
              <span dir="auto" className={cn("line-clamp-2 font-bk-body font-semibold text-bk-ink", size === "sm" ? "text-xs leading-snug" : "text-[13px] leading-snug")}>
                {cardName(product)}
              </span>
              <Price product={product} locale={locale} className={size === "sm" ? "text-xs" : "text-[13px]"} />
            </span>
          </StoreLink>
        </li>
      ))}
    </ul>
  );
}
