// =====================================================================
// Section — hair_part
// =====================================================================
// A hair care shop's opening: long hair hangs over the whole screen, a comb
// comes down the middle and it parts, with the shop's word behind it. The
// shopper combs it with a finger, and says how her own hair is: the hair on
// the screen turns wavy or curly, and one product for it comes up.
//
// Honest by construction: a product is only shown for a kind of hair when
// the merchant chose it, or when its own name says what it is.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { say } from "../../t3/shared";
import { oneFor } from "../one-for";
import { HairPartClient } from "./hair_part.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  question_i18n: i18nStringSchema,
  straight_word_i18n: i18nStringSchema,
  straight_product_ids: z.array(z.string()).max(6),
  wavy_word_i18n: i18nStringSchema,
  wavy_product_ids: z.array(z.string()).max(6),
  curly_word_i18n: i18nStringSchema,
  curly_product_ids: z.array(z.string()).max(6),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "خصلة", en: "Strand", ku: "قژ" },
  body_i18n: { ar: "كلشي لشعرج", en: "Everything for your hair", ku: "هەموو شتێک بۆ قژت" },
  question_i18n: { ar: "شعرج شلونه؟", en: "How is your hair?", ku: "قژت چۆنە؟" },
  straight_word_i18n: { ar: "ناعم", en: "Straight", ku: "ساف" },
  straight_product_ids: [],
  wavy_word_i18n: { ar: "مموج", en: "Wavy", ku: "شەپۆلاوی" },
  wavy_product_ids: [],
  curly_word_i18n: { ar: "كيرلي", en: "Curly", ku: "لوول" },
  curly_product_ids: [],
  cta_label_i18n: { ar: "شوفي كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
  cta_href: "/products",
};

/** What shops write on a bottle that is for this hair, and what is usually
 *  reached for first. */
const FOR = {
  straight: ["ناعم", "املس", "straight", "زيت", "oil"],
  wavy: ["مموج", "ويفي", "wavy", "سيروم", "سيرم", "serum"],
  curly: ["كيرلي", "مجعد", "curly", "ماسك", "قناع", "mask"],
} as const;
/** The same words on a bottle for something else. */
const NOT_HAIR = ["وجه", "بشرة", "جسم", "لحية", "عيون", "شفايف", "طبخ", "face", "facial", "skin", "body", "beard", "eye", "eyelash", "eyebrow", "lip", "lipstick"];

function HairPartRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  const kinds = (["straight", "wavy", "curly"] as const).map((id) => ({
    id,
    label: resolveI18n(props[`${id}_word_i18n`], locale),
    product: oneFor(ctx, props[`${id}_product_ids`], FOR[id], NOT_HAIR),
  }));
  return (
    <HairPartClient
      word={resolveI18n(props.heading_i18n, locale)}
      line={resolveI18n(props.body_i18n, locale)}
      question={resolveI18n(props.question_i18n, locale)}
      suggests={say(locale, "نقترحلج", "We suggest")}
      kinds={kinds}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "hair_part",
  category: "hero",
  name: { en: "Hair that parts", ar: "شعر ينفتح" },
  description: {
    en: "Long hair hangs over the screen and a comb parts it. The shopper combs it, says how her hair is, and sees what suits it.",
    ar: "شعر طويل يغطي الشاشة والمشط يفتحه. الزبونة تمشطه بإصبعها، وتگول شعرها شلونه وتشوف شنو يناسبه.",
  },
  thumbnail: "/sections/hair_part.svg",
  valid_on: ["home", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: (raw) => ["straight", "wavy", "curly"].flatMap((id) => picksFrom(`${id}_product_ids`)(raw)),
  render: HairPartRender,
};

registerSection(definition);
export default definition;
