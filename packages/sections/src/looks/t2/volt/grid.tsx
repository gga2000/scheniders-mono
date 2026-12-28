// Volt's product tiles. The photo melts into a white tile with nothing lying on
// it, and the price is the biggest thing under it, the way to buy beside it. A
// tile is drawn once here, small; the wall makes the large ones by the place
// they stand in (VOLT_WALL).

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPriceParts, formatPercent } from "../../../helpers/format";
import { nameWidth } from "../../../helpers/name-width";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass, readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { AddButton } from "../add.lazy";
import { T2Icon } from "../icons";
import { cardFacts, flow, productSpecs, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords } from "../kit";
import { isCutOut, OWN_BOX, PhotoLink, Pic } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { VOLT_PARTS, VOLT_WALL } from "./css";
import { Dunes } from "./dunes";

/** A circle; on a computer's large tiles the wall opens it into a pill with its word. */
const ADD = "vt-add inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-full font-bk-body text-[16px] font-bold [&>span]:hidden";

function VoltCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const own = !isCutOut(product.image_url);
  const specs = productSpecs(product, locale).filter((s) => s.value.length <= 18).slice(0, 3);
  const sizes = wallSizes(index % VOLT_WALL.group === 0 ? "(max-width:1024px) 56vw, 48vw" : "(max-width:1024px) 48vw, 24vw");
  const faded = f.soldOut && "opacity-40 grayscale";
  const clip = <CardClip product={product} locale={locale} />;
  return (
    <article data-own={own || undefined} className={cn("volt-rise group relative flex flex-col overflow-hidden rounded-[24px] bg-bk-surface-alt [--pad:10px] [container-type:inline-size] lg:[--pad:16px]", flow(locale))}>
      <Paint look="volt" css={VOLT_PARTS} />
      <div className={cn("vt-photo relative", own ? OWN_BOX : "aspect-square")}>
        {own && product.image_url ? (
          <WholePhoto src={product.image_url} alt="" priority={priority} sizes={sizes} crop={0.12} className={cn(faded)}>
            {clip}
          </WholePhoto>
        ) : (
          <>
            <Pic src={product.image_url} alt="" priority={priority} name={f.name} sizes={sizes} className={cn("p-[--pad] transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none", faded)} />
            {clip}
          </>
        )}
        <PhotoLink href={f.href} />
      </div>
      <div className={cn("vt-words relative flex flex-1 flex-col pb-1.5 pe-1.5 ps-3.5 lg:pb-3 lg:pe-3 lg:ps-5", own ? "pt-3" : "pt-1")}>
        <h3 data-long={f.long || undefined} className={cn("vt-name line-clamp-2 text-balance font-bk-body text-[14px] font-medium leading-[1.55] lg:text-[16px]", readingTextClass(locale))}>
          {/* The whole tile opens the product. */}
          <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
            {f.name}
          </StoreLink>
        </h3>
        {(f.colours.length > 0 || f.low || f.soldOut) && (
          <p className="mt-1.5 flex items-center gap-1.5 font-bk-body text-[12px] font-bold">
            {f.colours.map((c) => (
              <span key={c.label} aria-hidden="true" className={cn("h-3.5 w-3.5 rounded-full border border-bk-ink/15", !c.available && "opacity-30")} style={{ backgroundColor: c.hex }} />
            ))}
            {f.soldOut ? t2String("sold_out", locale) : f.low ? t2String("left", locale, { n: f.left }) : null}
          </p>
        )}
        {/* A small tile has no room for these: the wall shows them on a large one. */}
        {specs.length > 0 && (
          <dl className="vt-specs hidden font-bk-body">
            {specs.map((s) => (
              <div key={s.key} className="flex items-baseline justify-between gap-3 border-b border-bk-ink/10">
                <dt className="min-w-0 truncate text-bk-ink-soft">{s.label}</dt>
                <dd className="shrink-0 font-bold tabular-nums [unicode-bidi:isolate]">
                  <bdi>{s.value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {/* It lies over the name's link: only the button takes a tap of its own. */}
        <div className="vt-buy pointer-events-none relative mt-auto flex items-center gap-1 pt-2.5">
          <div className="vt-cost min-w-0 flex-1 [container-type:inline-size]">
            {f.off !== null && (
              <p className="font-bk-body text-[12px] leading-[1.4] tabular-nums text-bk-ink-soft [unicode-bidi:isolate]">
                <s>
                  <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
                </s>{" "}
                <b className="text-bk-danger">
                  <bdi>{formatPercent(f.off, locale)}</bdi>
                </b>
              </p>
            )}
            <p className="vt-price whitespace-nowrap font-bk-display text-[18px] font-bold leading-[1.3]" style={{ "--ems": (nameWidth(price.amount) * 1.2).toFixed(2), "--unit": nameWidth(price.currency) } as CSSProperties}>
              <bdi>{price.amount}</bdi> <span className="vt-unit font-bk-body text-[11px] font-normal text-bk-ink-soft">{price.currency}</span>
            </p>
          </div>
          {!f.soldOut && (
            <div className={cn("vt-put relative z-10 flex h-11 min-w-11 shrink-0 justify-end", !f.needsChoice && "pointer-events-auto")}>
              {f.needsChoice ? (
                <span aria-hidden="true" className={cn(ADD, "bg-bk-ink text-bk-surface")}>
                  <span>{t2String("options", locale)}</span>
                  <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
                </span>
              ) : (
                <AddButton
                  item={toAddItem(product)}
                  locale={locale}
                  label
                  folds
                  className={cn(ADD, "bg-bk-primary text-bk-on-primary")}
                  stepperClassName="vt-step h-11 rounded-full bg-bk-ink text-bk-surface"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** The products that stand on one screen with a category's name. */
const FIRST_ROWS = 4;

const HEAD = "px-2 font-bk-display text-[34px] font-bold leading-[1.25] text-bk-ink text-balance lg:text-[56px]";

export const voltGrid: LookGrid = {
  Card: VoltCard,
  gridClassName: "volt-wall grid grid-flow-dense grid-cols-2 gap-1.5 lg:grid-cols-4 lg:gap-2",
  boxClassName: `volt-box -mx-2 lg:mx-0 ${WIDE_BOX}`,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-[68px] rounded-[24px] bg-bk-ink px-6 text-[20px] font-bold text-bk-surface lg:min-h-20",
  moreNeedsMore: true,
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-4 mt-6 lg:mb-8 lg:mt-14", flow(locale))}>
      {heading && (
        <h2 data-i18n-field="heading_i18n" className={HEAD}>
          {heading}
        </h2>
      )}
      {subheading && (
        <p data-i18n-field="subheading_i18n" className="px-2 text-balance font-bk-body text-[15px] text-bk-ink-soft">
          {subheading}
        </p>
      )}
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    const name = ctx.category?.name ?? "";
    const photo = ctx.category?.banner_url || ctx.category?.image_url;
    // Without a photo of its own it borrows one from further down its wall: the
    // photos that stand right under it would be there twice.
    const under = ctx.products.slice(0, FIRST_ROWS).map((p) => p.image_url);
    const cut = ctx.products.find((p) => p.image_url && !under.includes(p.image_url))?.image_url;
    const alone = !photo && !cut;
    return (
      <div className={cn("vt-lead mb-1.5 flex gap-1.5 lg:mb-2 lg:gap-2", flow(locale))}>
        <Paint look="volt" css={VOLT_PARTS} />
        <div data-side={readsRtl(locale) ? undefined : "left"} className="vt-sky relative isolate flex min-h-48 min-w-0 flex-[1.7] flex-col overflow-hidden rounded-[24px] px-5 pt-5 lg:min-h-80 lg:flex-[3] lg:px-9 lg:pt-8">
          <Dunes photo="wide" sizes="(max-width:1024px) 160vw, 96vw" />
          <div className={TITLE_BOX}>
            <h1 className="text-balance font-bk-display text-[34px] font-bold leading-[1.2] lg:text-[80px]" style={{ ...wholeWords(name, alone ? "clamp(56px,9vw,130px)" : "clamp(40px,6.7vw,96px)"), "--ems": nameWidth(name) } as CSSProperties}>
              {name}
            </h1>
            {ctx.category?.description && <p className="mt-1.5 max-w-prose font-bk-body text-[15px] leading-relaxed lg:mt-3 lg:text-lg">{ctx.category.description}</p>}
          </div>
        </div>
        {!alone && (
          <div className="relative flex-1 overflow-hidden rounded-[24px] bg-bk-surface-alt">
            <Pic src={photo || cut} alt="" mode={photo ? "fill" : "cut"} priority sizes="(max-width:1024px) 40vw, 26vw" className={cn("volt-photo", !photo && "p-3 lg:p-8")} />
          </div>
        )}
      </div>
    );
  },
};
