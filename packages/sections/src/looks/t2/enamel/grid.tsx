// Enamel's product wall: long oak shelves. Every product stands on its shelf,
// and its price hangs from the shelf's edge on a small enamel plate. On a
// phone the first one that is taller than the shelves are high stands on the
// floor beside its words, with its height next to it (css.ts, TOWER), and so
// do two heavy machines beside each other (HEAVY). A cut-out is drawn the
// smaller, the smaller the thing is.

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { shownSize } from "../../../helpers/fit-scale";
import { formatPrice, formatPriceParts, formatPercent } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { AddButton } from "../add.lazy";
import { cardFacts, flow, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { isCutOut, OWN_BOX, Pic } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { ENAMEL_PARTS, ROOM } from "./css";
import { TALL_FROM_CM, TOWERS_FROM_CM } from "./room";

/** How high a cut-out is drawn, in widths of its place: a washing machine as
 *  high as its place is wide, a fridge higher, and what is smaller less, though
 *  never so little that it cannot be seen well. */
const WASHER_CM = 85;
const drawnHigh = ({ width_cm, height_cm }: { width_cm: number; height_cm: number }) => {
  const longest = Math.max(width_cm, height_cm);
  return ((longest / WASHER_CM) ** (longest > WASHER_CM ? 0.28 : 0.42) * Math.min(1, height_cm / width_cm)).toFixed(3);
};

function EnamelCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const own = !isCutOut(product.image_url);
  const sizes = wallSizes("(max-width:1024px) 48vw, 24vw");
  const faded = f.soldOut && "opacity-45 grayscale";
  const clip = <CardClip product={product} locale={locale} />;
  const size = shownSize(product, undefined)?.size;
  const height = size?.height_cm ?? 0;
  const tower = height >= TOWERS_FROM_CM;
  const drawn = !own && size ? ({ "--drawn": drawnHigh(size) } as CSSProperties) : undefined;
  return (
    <article data-long={(tower && f.long) || undefined} data-floor={(!own && height >= TALL_FROM_CM) || undefined} className={cn("group relative flex flex-col", tower && "en-tower")}>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <div
        className={cn("en-inside relative z-[1]", own ? cn(OWN_BOX, "en-print mx-2.5 mb-1 mt-4 lg:mx-6 lg:mt-8") : "mx-4 mt-6 aspect-square lg:mx-10 lg:mt-10", drawn && "en-sized")}
        style={drawn}
      >
        {own && product.image_url ? (
          <WholePhoto
            src={product.image_url}
            alt=""
            priority={priority}
            sizes={sizes}
            crop={0.12}
            className={cn("transition-[scale] duration-300 group-hover:scale-105 motion-reduce:transition-none", faded)}
          >
            {clip}
          </WholePhoto>
        ) : (
          <>
            <Pic
              src={product.image_url}
              alt=""
              priority={priority}
              name={f.name}
              sizes={sizes}
              className={cn("en-stand object-bottom transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none", faded)}
            />
            {clip}
          </>
        )}
        {tower && (
          <p className="en-height hidden font-bk-body text-[15px] font-bold tabular-nums">
            <span>
              <bdi>{height}</bdi> {locale === "en" ? "cm" : "سم"}
            </span>
          </p>
        )}
      </div>
      <div className="en-shelf" aria-hidden="true" />
      <p
        className="en-label relative z-[1] mx-auto -mt-[15px] whitespace-nowrap px-4 py-1.5 font-bk-display text-[19px] font-bold leading-[1.35] tabular-nums text-bk-primary-text lg:-mt-5 lg:px-6 lg:py-2 lg:text-[26px]"
        style={tower ? ({ "--ems": nameWidth(price.amount) } as CSSProperties) : undefined}
      >
        <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-medium">{price.currency}</span>
      </p>
      <div className="flex flex-1 flex-col items-center px-3 pb-7 pt-2.5 text-center lg:pb-10 lg:pt-3.5">
        {f.off !== null && (
          <p className="font-bk-body text-[12.5px] tabular-nums text-bk-ink-soft">
            <s>
              <bdi>{formatPrice(product.compare_at_price ?? 0, locale)}</bdi>
            </s>{" "}
            <bdi className="font-bold text-bk-primary-text">{formatPercent(f.off, locale)}</bdi>
          </p>
        )}
        <h3 className="line-clamp-2 text-balance font-bk-body text-[15px] font-semibold leading-[1.6] text-bk-ink lg:text-[17px]">
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:z-[1] after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {(f.soldOut || f.low) && (
          <p className="font-bk-body text-[12.5px] font-bold text-bk-primary-text">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>
        )}
        <span className="pointer-events-none relative z-10 mt-auto pt-3 [&>*]:pointer-events-auto">
          {f.soldOut || f.needsChoice ? (
            <StoreLink href={f.href} tabIndex={-1} className="inline-flex h-11 items-center rounded-full px-7 font-bk-body text-[15px] font-bold text-bk-primary-text shadow-[inset_0_0_0_2px_var(--bk-primary)]">
              {t2String(f.soldOut ? "open" : "options", locale)}
            </StoreLink>
          ) : (
            <AddButton
              item={toAddItem(product)}
              locale={locale}
              label
              className="h-11 rounded-full bg-bk-primary px-6 font-bk-body text-[15px] font-bold text-bk-on-primary transition-transform active:scale-95 motion-reduce:transition-none"
              stepperClassName="h-11 min-w-[116px] rounded-full bg-bk-primary text-bk-on-primary"
            />
          )}
        </span>
      </div>
    </article>
  );
}

export const enamelGrid: LookGrid = {
  Card: EnamelCard,
  gridClassName: "en-cupboards -mx-4 grid grid-cols-2 max-lg:grid-flow-dense lg:mx-0 lg:grid-cols-[repeat(24,minmax(0,1fr))]",
  boxClassName: WIDE_BOX,
  moreClassName: "en-label min-h-14 px-10 font-bk-display text-[22px] font-bold text-bk-primary-text",
  moreNeedsMore: true,
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn(flow(locale), "mb-7 mt-10 px-5 text-center lg:mb-12 lg:mt-20")}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[40px] font-bold leading-[1.4] text-bk-primary-text lg:text-[68px]">
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="text-balance font-bk-body text-[16px] text-bk-ink-soft">
          {subheading}
        </p>
      )}
    </div>
  ),
  /** The kitchen's own wall from one edge of the screen to the other, down to
   *  its worktop, and the category's name on an enamel sign that hangs there. */
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    const name = ctx.category?.name ?? "";
    return (
      <div className={cn(flow(locale), "en-room relative isolate mb-8 pb-16 pt-[60px] text-center lg:mb-14 lg:pb-[104px] lg:pt-24")}>
        <Paint look="enamel" css={ENAMEL_PARTS} />
        <Paint look="enamel-room" css={ROOM} />
        <div aria-hidden="true" className="absolute inset-y-0 left-1/2 -z-10 flex w-screen -translate-x-1/2 flex-col">
          <div className="en-tiles flex-1 [--cm:3.6px] [--sill:-24] [--skirting:0] [--sun:84%] lg:[--cm:5px]" />
          <div className="en-shelf" />
        </div>
        <div className={cn(TITLE_BOX, "mx-9 flex justify-center lg:mx-24")}>
          <h1
            className="en-plate en-roped en-swing -mx-8 px-8 py-2.5 font-bk-display font-bold leading-[1.45] text-bk-primary-text lg:-mx-20 lg:px-20 lg:py-4"
            style={wholeWords(name, "clamp(40px,5.6vw,84px)")}
          >
            {name}
          </h1>
        </div>
        {ctx.category?.description && <p className="mx-auto mt-6 max-w-prose font-bk-body text-[16px] font-semibold leading-relaxed text-[#2b130d]">{ctx.category.description}</p>}
      </div>
    );
  },
};
