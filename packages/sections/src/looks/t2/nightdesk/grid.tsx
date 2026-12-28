// Night desk's product wall: photos edge to edge with no frames. Our own were
// taken in the dark, and the name and price rise out of them. Any other photo
// shows whole and bright, with its words beside it on the dark. A tile is drawn
// once here, small; the wall makes the large ones by the place they stand in
// (NIGHT_WALL).

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { formatPriceParts, formatPercent } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { readingTextClass, readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { AddButton } from "../add.lazy";
import { T2Icon } from "../icons";
import { cardFacts, flow, markRoom, t2String, TITLE_BOX, toAddItem, WIDE_BOX, wholeWords, WORDS_EDGE } from "../kit";
import { isCutOut, PhotoLink, Pic } from "../pic";
import { Paint } from "../paint";
import { wallSizes } from "../wall";
import { NIGHT_PARTS, NIGHT_WALL } from "./css";

const ADD = "nd-add h-11 w-11 items-center justify-center gap-2 font-bk-body text-[16px] font-bold";

function NightCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  const f = cardFacts(product, lowStockThreshold);
  const price = formatPriceParts(product.price, locale);
  const own = !isCutOut(product.image_url);
  const sizes = wallSizes(index % NIGHT_WALL.group === 0 ? "(max-width:1024px) 100vw, 50vw" : "(max-width:1024px) 50vw, 25vw");
  return (
    <article
      data-own={own || undefined}
      className={cn("group relative place-self-stretch overflow-hidden [container-type:inline-size]", own ? "flex flex-col" : "nd-night aspect-[3/4] bg-bk-surface-alt lg:aspect-[4/5]", flow(locale))}
      style={{ "--to": readsRtl(locale) ? "left" : "right" } as CSSProperties}
    >
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <div className={cn("nd-photo overflow-hidden", own ? "relative aspect-square shrink-0 bg-bk-surface-alt" : "absolute inset-0", f.soldOut && "opacity-40 grayscale")}>
        <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none">
          {own && product.image_url ? (
            <WholePhoto src={product.image_url} alt="" priority={priority} sizes={sizes} crop={0.12} />
          ) : (
            <Pic src={product.image_url} alt="" mode="fill" priority={priority} name={f.name} sizes={sizes} className="object-[50%_30%]" />
          )}
        </div>
        <CardClip product={product} locale={locale} />
      </div>
      {!own && <div className="nd-dark nd-shade absolute inset-0" aria-hidden="true" />}
      <PhotoLink href={f.href} />
      <div className={cn("nd-words flex items-end justify-between gap-2", own ? "relative flex-1 px-3.5 pb-5 pt-3 lg:px-5 lg:pb-7 lg:pt-4" : "absolute inset-x-0 bottom-0 p-3.5 lg:p-6")}>
        {/* Only a large tile lights the edge of its photo. */}
        {own && <span aria-hidden="true" className="nd-edge nd-beam absolute inset-x-0 top-0 hidden h-[3px]" />}
        <div className={cn("min-w-0", own && "flex flex-col self-stretch")}>
          <h3 data-long={f.long || undefined} className={cn("nd-name line-clamp-2 font-bk-body text-[14px] font-medium leading-[1.5] text-bk-ink lg:text-[16px]", readingTextClass(locale))}>
            <StoreLink href={f.href} className="after:absolute after:inset-0 after:content-['']">
              {f.name}
            </StoreLink>
          </h3>
          <p className={cn("flex flex-wrap items-baseline gap-x-2 font-bk-display text-bk-ink", own ? "mt-auto pt-0.5" : "mt-0.5")}>
            <span className="nd-price whitespace-nowrap text-[20px] font-semibold tabular-nums">
              <bdi>{price.amount}</bdi> <span className="font-bk-body text-[12px] font-normal text-bk-ink-soft">{price.currency}</span>
            </span>
            {f.off !== null && (
              <span className="font-bk-body text-[12px] tabular-nums text-bk-ink-soft">
                <s>
                  <bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi>
                </s>{" "}
                <bdi className="font-bold text-bk-primary-text">{formatPercent(f.off, locale)}</bdi>
              </span>
            )}
          </p>
          {(f.soldOut || f.low) && (
            <p className="font-bk-body text-[12px] font-bold text-bk-primary-text">{f.soldOut ? t2String("sold_out", locale) : t2String("left", locale, { n: f.left })}</p>
          )}
        </div>
        {f.soldOut ? null : f.needsChoice ? (
          // The whole tile opens the product: an arrow stands where the others have a plus.
          <span aria-hidden="true" className={cn(ADD, "pointer-events-none inline-flex shrink-0 border border-bk-ink/60 text-bk-ink [&>span]:hidden")}>
            <span>{t2String("options", locale)}</span>
            <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
          </span>
        ) : (
          <span className="relative z-10">
            <AddButton
              item={toAddItem(product)}
              locale={locale}
              label
              className={cn(ADD, "border border-bk-ink/60 bg-bk-surface/30 text-bk-ink backdrop-blur-sm hover:border-bk-primary hover:bg-bk-primary hover:text-bk-on-primary [&>span]:hidden")}
              stepperClassName="nd-step h-11 bg-bk-primary text-bk-on-primary"
            />
          </span>
        )}
      </div>
    </article>
  );
}

export const nightGrid: LookGrid = {
  Card: NightCard,
  gridClassName: "nd-wall -mx-4 grid grid-flow-dense grid-cols-2 gap-[3px] lg:mx-0 lg:grid-cols-4",
  boxClassName: WIDE_BOX,
  moreClassName: "w-full justify-between font-bk-display lg:w-auto lg:min-w-[420px] min-h-16 border-b-2 border-bk-primary-text px-1 text-[24px] font-bold text-bk-ink lg:text-[32px]",
  Heading: ({ heading, subheading, locale }) => (
    <div className={cn("mb-6 mt-10 flex gap-4 px-1 lg:mb-10 lg:mt-20", WORDS_EDGE, flow(locale))}>
      <span aria-hidden="true" className="nd-beam nd-grow w-[3px] shrink-0 rounded-full" />
      <div>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className={cn("text-balance font-bk-display text-[42px] font-bold leading-[1.2] text-bk-ink lg:text-[72px]", markRoom(locale))}>
            {heading}
          </h2>
        )}
        {subheading && (
          <p data-i18n-field="subheading_i18n" className="font-bk-body text-[15px] text-bk-ink-soft lg:text-lg">
            {subheading}
          </p>
        )}
      </div>
    </div>
  ),
  CategoryHead: ({ ctx }) => {
    const { locale } = ctx.runtime;
    const first = ctx.products[0]?.image_url;
    // A category without a photo of its own opens on its name: its first
    // product is the wall's large photo right under it.
    const lead = ctx.category?.banner_url || ctx.category?.image_url || (isCutOut(first) ? first : null);
    const own = !isCutOut(lead);
    const words = (
      <div className={cn("relative w-full p-5 lg:p-10", TITLE_BOX)}>
        <h1 className="font-bk-display text-[44px] font-bold leading-[max(1.15,var(--t2-lead,0))] text-bk-ink lg:text-[104px]" style={wholeWords(ctx.category?.name ?? "", "clamp(56px,8.4vw,120px)")}>
          {ctx.category?.name}
        </h1>
        {ctx.category?.description && <p className="mt-1 max-w-prose font-bk-body text-[15px] leading-relaxed text-bk-ink-soft">{ctx.category.description}</p>}
      </div>
    );
    if (lead && !own) {
      return (
        <div className={cn("nd-night relative mb-6 flex h-[46svh] min-h-72 items-end overflow-hidden bg-bk-surface", flow(locale))}>
          <Paint look="nightdesk" css={NIGHT_PARTS} />
          <Pic src={lead} alt="" mode="fill" priority sizes="100vw" className="nd-on" />
          <div className="nd-shade absolute inset-0" aria-hidden="true" />
          {words}
        </div>
      );
    }
    return (
      <div className={cn("mb-6 overflow-hidden", lead ? "lg:flex lg:h-[46svh] lg:min-h-80 lg:flex-row-reverse" : "pt-4 lg:pt-10", flow(locale))}>
        <Paint look="nightdesk" css={NIGHT_PARTS} />
        {lead && (
          <div className="relative h-[34svh] min-h-60 shrink-0 overflow-hidden lg:h-auto lg:w-[54%]">
            <div className="nd-on absolute inset-0">
              <WholePhoto src={lead} alt="" priority sizes="(max-width:1024px) 100vw, 54vw" crop={0.2} />
            </div>
          </div>
        )}
        <div className="relative lg:flex lg:min-w-0 lg:flex-1 lg:items-end">
          {lead && <span aria-hidden="true" className="nd-beam absolute inset-x-0 top-0 h-[3px] lg:inset-y-0 lg:start-auto lg:h-auto lg:w-[3px]" />}
          {words}
        </div>
      </div>
    );
  },
};
