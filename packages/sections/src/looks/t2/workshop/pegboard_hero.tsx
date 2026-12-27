// =====================================================================
// Section — pegboard_hero
// =====================================================================
// The shop's own tools hanging on a pegboard, big, each from its hook and
// still swinging when the page opens. Every tool is a link to its product.
// The line and one button stand on the board beside them.
// =====================================================================

import { z } from "zod";
import { EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";
import { flow, longLine, productHref, showable } from "../kit";
import { LiftFilter } from "../pic";
import { Paint } from "../paint";
import { WORKSHOP_PARTS } from "./css";
import { Hung } from "./hung";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
  /** The tools on the board; empty = the shop's newest. */
  product_ids: z.array(z.string()).max(5),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "كل عدّة ومكانها", en: "Every tool in its place", ku: "هەر ئامرازێک لە شوێنی خۆی" },
  sub_i18n: undefined,
  cta_label_i18n: { ar: "شوف العدّة", en: "See the tools", ku: "ئامرازەکان ببینە" },
  cta_href: "/products",
  product_ids: [],
};

/** Where each example tool hangs, in % of the board. Their white grounds melt
 *  into it, so the boxes overlap. */
const SPOTS = [
  { left: "33%", top: "-1%", width: "68%", sw: "5deg", wait: "0s" },
  { left: "-5%", top: "2%", width: "46%", sw: "-9deg", wait: ".12s" },
  { left: "40%", top: "48%", width: "62%", sw: "-6deg", wait: ".24s" },
  { left: "-13%", top: "44%", width: "50%", sw: "10deg", wait: ".06s" },
  { left: "8%", top: "51%", width: "56%", sw: "-8deg", wait: ".18s" },
];

/** The merchant's own photos may have grounds of their own, so they hang
 *  side by side and never over one another. */
const APART = [
  { left: "38%", top: "2%", width: "60%", sw: "4deg", wait: "0s" },
  { left: "2%", top: "5%", width: "33%", sw: "-7deg", wait: ".12s" },
  { left: "50%", top: "59%", width: "44%", sw: "-5deg", wait: ".24s" },
  { left: "0%", top: "38%", width: "35%", sw: "8deg", wait: ".06s" },
  { left: "9%", top: "71%", width: "31%", sw: "-6deg", wait: ".18s" },
];

function PegboardHero({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const chosen = showable(pickedProducts(props.product_ids, ctx));
  const tools = (chosen.length > 0 ? chosen : showable(ctx.products)).slice(0, SPOTS.length);
  const spots = tools.every((p) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX)) ? SPOTS : APART;
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  if (tools.length === 0 && !headline) return null;
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim();
  return (
    <section className={cn("relative overflow-hidden bg-bk-surface", flow(locale))}>
      <Paint look="workshop" css={WORKSHOP_PARTS} />
      <LiftFilter />
      {/* On a computer the board runs behind the whole opening and clears for the line. */}
      <span
        aria-hidden="true"
        className={cn("ws-board absolute inset-0 hidden lg:block", locale === "en" ? "[mask-image:linear-gradient(to_left,#000_52%,transparent_70%)]" : "[mask-image:linear-gradient(to_right,#000_52%,transparent_70%)]")}
      />
      <div className="relative mx-auto max-w-[96rem] lg:flex lg:min-h-[min(860px,calc(100svh_-_100px))] lg:items-center lg:justify-between lg:gap-10 lg:px-10">
        <div className="px-4 pt-9 lg:w-[40%] lg:shrink-0 lg:px-0 lg:pt-0">
          {headline && (
            <h1 data-i18n-field="headline_i18n" className="text-balance font-bk-display text-[length:max(34px,var(--k)*clamp(52px,15.8vw,132px))] font-black leading-[1.34] text-bk-ink lg:text-[length:max(44px,var(--k-lg)*clamp(64px,min(7.4vw,14.5svh),124px))]" style={longLine(headline, 24, 5.4, 4.6)}>
              {headline}
            </h1>
          )}
          {sub && (
            <p data-i18n-field="sub_i18n" className="mt-2 max-w-md font-bk-body text-[17px] font-medium leading-relaxed text-bk-ink lg:text-[20px]">
              {sub}
            </p>
          )}
          {cta && (
            <StoreLink
              href={props.cta_href || "/products"}
              data-i18n-field="cta_label_i18n"
              className="mt-5 inline-flex min-h-[60px] items-center gap-6 bg-bk-primary px-7 font-bk-display text-[19px] font-black text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none"
            >
              {cta}
              <T2Icon name={locale === "en" ? "forward" : "back"} />
            </StoreLink>
          )}
        </div>
        {tools.length > 2 ? (
          <div className="relative mt-7 aspect-[9/10] [direction:ltr] lg:mt-0 lg:h-[min(860px,calc(100svh_-_100px),62vw)] lg:shrink-0">
            <span aria-hidden="true" className="ws-board absolute inset-0 lg:hidden" />
            {tools.map((p, i) => {
              const s = spots[i];
              return (
                <StoreLink
                  key={p.id}
                  href={productHref(p)}
                  aria-label={cardName(p)}
                  className="ws-swing absolute block aspect-square"
                  style={{ left: s.left, top: s.top, width: s.width, animationDelay: s.wait, ["--sw" as string]: s.sw }}
                >
                  <Hung src={p.image_url} priority={i < 2} sizes="(max-width:1024px) 68vw, 38vw" />
                  <span aria-hidden="true" className="ws-hook absolute left-1/2 top-[3%] -translate-x-1/2" />
                </StoreLink>
              );
            })}
          </div>
        ) : (
          tools[0] && (
            <StoreLink href={productHref(tools[0])} aria-label={cardName(tools[0])} className="ws-swing relative mx-8 mt-4 block aspect-square lg:mx-0 lg:mt-0 lg:flex-1">
              <Hung src={tools[0].image_url} priority sizes="(max-width:1024px) 90vw, 55vw" />
              <span aria-hidden="true" className="ws-hook absolute left-1/2 top-[2%] -translate-x-1/2" />
            </StoreLink>
          )
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "pegboard_hero",
  category: "hero",
  name: { en: "Tools on a pegboard", ar: "العدّة معلّقة على اللوح" },
  description: {
    en: "Five of your products hanging large on a workshop board, with one line and one button.",
    ar: "خمس منتجات من متجرك معلّقة على لوح الورشة، ويمها جملة وزر.",
  },
  showsWhen: { en: "Needs a product with a photo, or a headline.", ar: "يحتاج منتج عليه صورة، أو جملة.", at: "products" },
  thumbnail: "/sections/pegboard_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PegboardHero,
};

registerSection(definition);
export default definition;
