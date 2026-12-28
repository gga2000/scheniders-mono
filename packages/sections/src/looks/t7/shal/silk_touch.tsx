// =====================================================================
// Section — silk_touch
// =====================================================================
// A scarf shop's opening: the whole screen is silk and one word is dyed
// into it, «المسيه». Touch it and it answers: it gathers under the finger,
// follows it, springs back. Tap it, or one of the samples under it, and a
// new colour runs out through the cloth from that place. The button then
// leads to the scarf of that colour, when the shop has one.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { productHref, searchHref } from "../../t3/shared";
import { tell } from "../tell";
import { namedIn } from "./named";
import { SilkTouchClient } from "./silk_touch.lazy";
import { finished, hexOrEmpty } from "../finished";

const schema = z.object({
  /** Dyed into the silk. One word is best. */
  heading_i18n: i18nStringSchema,
  /** The silk takes the next one with every touch. */
  colours: z.array(z.object({ label_i18n: i18nStringSchema, hex: hexOrEmpty })).min(1).max(6),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "المسيه", en: "Touch it", ku: "دەستی لێ بدە" },
  colours: [
    { label_i18n: { ar: "بنفسجي", en: "Lilac", ku: "بنەوشەیی" }, hex: "#a98bd0" },
    { label_i18n: { ar: "خمري", en: "Burgundy", ku: "شەرابی" }, hex: "#8f0f2c" },
    { label_i18n: { ar: "بيج", en: "Beige", ku: "بێژ" }, hex: "#dcc09a" },
    { label_i18n: { ar: "زيتي", en: "Olive", ku: "زەیتوونی" }, hex: "#66703a" },
    { label_i18n: { ar: "أسود", en: "Black", ku: "ڕەش" }, hex: "#1d1a20" },
  ],
  cta_label_i18n: { ar: "شوفي الشالات", en: "See the scarves", ku: "شاڵەکان ببینە" },
  cta_href: "/products",
};

function SilkTouchRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  const shop = label && props.cta_href ? { label, href: props.cta_href } : null;
  return (
    <SilkTouchClient
      word={resolveI18n(props.heading_i18n, locale)}
      colours={finished(props.colours, (c) => c.hex !== "", defaultProps.colours).map((c) => {
        const name = resolveI18n(c.label_i18n, locale);
        const ours = ctx.products.filter((p) => p.image_url && namedIn(p, c.label_i18n, locale));
        const found = ours.length === 1 ? productHref(ours[0]) : searchHref((ours[0] && namedIn(ours[0], c.label_i18n, locale)) ?? name);
        return { label: name, hex: c.hex, shop: ours.length > 0 ? { label: tell(locale, "أريد هذا اللون", "I want this colour", "ئەم ڕەنگەم دەوێت"), href: found } : shop };
      })}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "silk_touch",
  category: "hero",
  name: { en: "Touch the silk", ar: "المسي الحرير" },
  description: {
    en: "The screen is silk. It moves under the shopper's finger, and a tap lets another of your colours run through it.",
    ar: "الشاشة كلها حرير. يتحرك جوه إصبع الزبونة، وبلمسة يمشي بيه لون ثاني من ألوانك.",
  },
  thumbnail: "/sections/silk_touch.svg",
  valid_on: ["home", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: SilkTouchRender,
};

registerSection(definition);
export default definition;
