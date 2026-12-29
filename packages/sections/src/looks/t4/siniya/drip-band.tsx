// =====================================================================
// Section — drip_band
// =====================================================================
// A full band of colour with one close photo and a few large words, whose
// lower edge drips like syrup or ends in a paper scallop over whatever
// comes next. The photo's own ground should match the band.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Title } from "../shell/title";
import { DRIP_BAND_CSS } from "./drip-band.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** "dark": the shop's main colour; "accent": its second one. */
  tone: z.enum(["dark", "accent"]),
  edge: z.enum(["drip", "scallop", "straight"]),
  photo_side: z.enum(["start", "end"]),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الحلو يحلى بلمّتكم", en: "Sweeter when you share it", ku: "شیرینی لەگەڵ یەک خۆشترە" },
  body_i18n: { ar: "اختار الصينية، وإحنا نوصلها لباب البيت.", en: "Pick the tray and we bring it to your door.", ku: "سینییەکە هەڵبژێرە، ئێمە دەیگەیەنینە بەر دەرگات." },
  image_url: "/example-products/looks/t4_siniya/syrup.webp",
  tone: "dark",
  edge: "drip",
  photo_side: "start",
  cta_label_i18n: undefined,
  cta_href: "/products",
};

function DripBandRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const body = resolveI18n(props.body_i18n, locale);
  const cta = resolveI18n(props.cta_label_i18n, locale);
  if (!heading && !props.image_url) return null;
  return (
    <section
      className={cn("t4db", readsRtl(locale) && "[direction:rtl]")}
      data-tone={props.tone}
      data-edge={props.edge}
      data-flip={props.photo_side === "end" || undefined}
    >
      <LookStyle id="drip-band" css={DRIP_BAND_CSS} />
      <div className="t4db-in">
        {props.image_url && (
          <div className="t4db-shot">
            <Photo src={props.image_url} alt="" sizes="(max-width: 899px) 100vw, 50vw" />
          </div>
        )}
        <div className="t4db-words">
          {heading && <Title text={heading} field="heading_i18n" />}
          {body && <p data-i18n-field="body_i18n">{body}</p>}
          {cta && (
            <StoreLink href={props.cta_href || "/products"} className="t4db-cta" data-i18n-field="cta_label_i18n">
              {cta}
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "drip_band",
  category: "story",
  name: { en: "Dripping band", ar: "شريط يقطر شيرة" },
  description: {
    en: "A band of colour with a close photo and large words; its lower edge drips like syrup or ends in a paper scallop.",
    ar: "شريط بلون واحد ويا صورة قريبة وكلام كبير، وحافته تقطر مثل الشيرة أو مقصوصة مثل ورق الصواني.",
  },
  showsWhen: { en: "Needs a heading or a photo.", ar: "يحتاج عنوان أو صورة." },
  thumbnail: "/sections/drip_band.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: DripBandRender,
};

registerSection(definition);
export default definition;
