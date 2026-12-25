// =====================================================================
// Section — desk_skyline
// =====================================================================
// How the page ends: pencils, notebooks and rulers stand like a city at
// dusk, one pencil lit, under one question and the way to the whole shop.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Title } from "../shell/title";
import { DESK_SKYLINE_CSS } from "./desk-skyline.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  link_label_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  wide_image_url: z.string().describe("image"),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_daftar/${name}.webp`;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو ناقص ميزك؟", en: "What is your desk missing?", ku: "مێزەکەت چی کەمە؟" },
  link_label_i18n: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
  image_url: photo("pencil-city"),
  wide_image_url: photo("pencil-city-wide"),
};

function DeskSkylineRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const link = resolveI18n(props.link_label_i18n, locale);
  return (
    <section className={cn("t4ds", rtl && "[direction:rtl]")}>
      <LookStyle id="desk-skyline" css={DESK_SKYLINE_CSS} />
      {props.image_url && (
        <div className="t4ds-photo">
          <Photo src={props.image_url} alt="" sizes="(max-width: 699px) 100vw, 1px" className="t4ds-tall" />
          <Photo src={props.wide_image_url || props.image_url} alt="" sizes="(max-width: 699px) 1px, 100vw" className="t4ds-wide" />
        </div>
      )}
      <div className="t4ds-words">
        <Title text={resolveI18n(props.heading_i18n, locale)} field="heading_i18n" />
        {link && (
          <StoreLink href="/products">
            <span data-i18n-field="link_label_i18n">{link}</span>
            <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-2xl" />
          </StoreLink>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "desk_skyline",
  category: "story",
  name: { en: "The desk as a city", ar: "الميز مدينة" },
  description: {
    en: "A photo of stationery standing like a city, one question over it and the way to all products.",
    ar: "صورة قرطاسية واقفة مثل المدينة، فوقها سؤال وزر لكل المنتجات.",
  },
  thumbnail: "/sections/desk_skyline.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: DeskSkylineRender,
};

registerSection(definition);
export default definition;
