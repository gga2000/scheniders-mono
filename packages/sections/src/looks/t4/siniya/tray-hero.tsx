// =====================================================================
// Section — sweet_tray_hero
// =====================================================================
// One tray, larger than the screen, that turns as the shopper scrolls, with
// the way into the shop as a round button standing still in its middle.
// The photo is a cut-out (a round thing on a transparent ground); the
// merchant swaps it for their own tray, cake or plate.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { nameWidth } from "../../../helpers/name-width";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Title } from "../shell/title";
import { TRAY_HERO_CSS } from "./tray-hero.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  subheading_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "صينية تكفي الكل", en: "A tray for everyone", ku: "سینییەک بۆ هەمووان" },
  subheading_i18n: { ar: "حلويات للبيت وللخطار.", en: "Sweets for home and for guests.", ku: "شیرینی بۆ ماڵ و بۆ میوان." },
  image_url: "/example-products/looks/t4_siniya/tray.webp",
  cta_label_i18n: { ar: "ذوق واختار", en: "Taste and pick", ku: "تام بکە و هەڵبژێرە" },
  cta_href: "/products",
};

function SweetTrayHeroRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const cta = resolveI18n(props.cta_label_i18n, locale);
  const sub = resolveI18n(props.subheading_i18n, locale);
  return (
    <section className={cn("t4th", rtl ? "[direction:rtl]" : "t4th-ltr")}>
      <LookStyle id="tray-hero" css={TRAY_HERO_CSS} />
      <div className="t4th-words">
        <Title as="h1" text={resolveI18n(props.heading_i18n, locale)} field="heading_i18n" />
        {sub && <p data-i18n-field="subheading_i18n">{sub}</p>}
      </div>
      <div className="t4th-plate">
        {props.image_url && (
          <div className="t4th-tray">
            <div className="t4th-spin">
              <Photo src={props.image_url} alt="" priority sizes="(max-width: 899px) 154vw, 62vw" className="object-contain" />
            </div>
          </div>
        )}
        {cta && (
          <StoreLink
            href={props.cta_href || "/products"}
            className="t4th-cta"
            data-i18n-field="cta_label_i18n"
            style={{ "--len": nameWidth(cta) } as CSSProperties}
          >
            {cta}
          </StoreLink>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "sweet_tray_hero",
  category: "hero",
  name: { en: "Turning tray", ar: "صينية تدور" },
  description: {
    en: "A tray larger than the screen that turns as the shopper scrolls, with a round button in its middle.",
    ar: "صينية أكبر من الشاشة تدور كلما ينزل الزبون، وزر مدوّر بنصها.",
  },
  thumbnail: "/sections/sweet_tray_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SweetTrayHeroRender,
};

registerSection(definition);
export default definition;
