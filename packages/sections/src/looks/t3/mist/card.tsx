// Mist's product card: the photo as a print with a soft corner, the name in
// heavy letters under it, and the price with its button on one line.

import type { CSSProperties } from "react";
import type { SectionRenderContext } from "../../../_types";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, PHOTO_EDGE, ProductPhoto, cardLine, productHref } from "../shared";
import { blockWidth, shorten, sizeFor } from "./letters";
import { SunTop } from "./sun_top";

/** A card's name on two lines, or on three when it is long: half a phone's
 *  page wide, a quarter of a computer's. */
function cardTitle(name: string) {
  const text = shorten(name, 3, 9);
  const lines = blockWidth(text, 2) <= 9 ? 2 : 3;
  const style = {
    "--name": sizeFor(text, lines, "(50vw - 1.4rem)", 1.1, 1.45),
    "--name-lg": sizeFor(text, lines, "min(15.5rem, 25vw - 2.2rem)", 1.35, 1.9),
  };
  return { text, style: style as CSSProperties };
}

function MistCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  const title = cardTitle(cardName(product));
  return (
    <article className={cn("flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink
          href={productHref(product)}
          aria-label={product.name}
          className={cn("group relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-bk-surface-alt lg:rounded-[1.75rem]", PHOTO_EDGE)}
        >
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 300px, (min-width:768px) 33vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute bottom-2 end-2 z-[1] rounded-full shadow-[0_.3rem_.9rem_rgb(58_26_2/.28)] lg:bottom-3 lg:end-3">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col lg:mt-4">
        <span style={title.style} className="text-balance pb-[.1em] font-bk-display text-[length:var(--name)] font-extrabold leading-[1.1] lg:text-[length:var(--name-lg)]">
          {title.text}
        </span>
        {line && <span className="mt-1 line-clamp-1 text-[.84rem] text-bk-ink-soft lg:text-base">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto pt-1.5 font-bk-display text-[1.2rem] font-extrabold leading-none lg:pt-2.5 lg:text-2xl" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function MistHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-5 lg:mb-9", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="text-balance font-bk-display text-[2.9rem] font-black leading-none lg:text-[5rem]">{heading}</h2>
      {subheading && <p className="mt-1.5 text-bk-ink-soft lg:text-lg">{subheading}</p>}
    </div>
  );
}

/** A category opens on the sunny wall: its name stands on the table's edge,
 *  its description lies on the table. */
function MistCategoryHead({ ctx }: { ctx: SectionRenderContext; count: number }) {
  const rtl = readsRtl(ctx.runtime.locale);
  const name = ctx.category?.name ?? "";
  return (
    <SunTop rtl={rtl} className="sun-bleed">
      <div className={rtl ? "text-right [direction:rtl]" : "text-left"}>
        <h1 className="sun-title text-balance font-bk-display font-black" data-long={name.length > 14 ? "" : undefined}>{name}</h1>
        <div className="sun-note">
          {ctx.category?.description && <p className="line-clamp-2 max-w-[34rem] text-pretty text-[.95rem] font-medium leading-snug lg:text-xl">{ctx.category.description}</p>}
        </div>
      </div>
    </SunTop>
  );
}

export const mistGrid: LookGrid = {
  Card: MistCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4 lg:gap-y-14",
  boxClassName: "mx-auto max-w-[84rem]",
  Heading: MistHeading,
  CategoryHead: MistCategoryHead,
};
