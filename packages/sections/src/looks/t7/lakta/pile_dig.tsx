// =====================================================================
// Section — pile_dig
// =====================================================================
// A bale shop's opening, the way its shoppers really shop: a heap of clothes
// and one word, «نبّش». Pull a sleeve and the piece comes away; under it all
// lies one of the shop's own products. Once it is bare it comes up with its
// paper tag, «لكطة!», and its price, and another can be dug for.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { PileDigClient } from "./pile_dig.lazy";
import { PHOTOS } from "./tag";

/** Our example hoodie, cut out of its photo. */
const CUT = { src: `${PHOTOS}/find.webp`, w: 800, h: 685, pin: "0.2,0.4" };
const MOST = 5;

const schema = z.object({
  /** One word is best: it lies on the heap. */
  heading_i18n: i18nStringSchema,
  /** On the tag of the piece that is found. */
  found_i18n: i18nStringSchema,
  /** What can be found, in this order. Empty: the first products in stock. */
  product_ids: z.array(z.string()).max(MOST),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "نبّش", en: "Dig in", ku: "بگەڕێ" },
  found_i18n: { ar: "لكطة!", en: "Found!", ku: "دۆزیتەوە!" },
  product_ids: [],
  cta_label_i18n: { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" },
  cta_href: "/products",
};

function PileDigRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const finds = chooseProducts(props.product_ids, ctx, MOST)
    .filter((p) => p.image_url)
    .map((p) => ({ product: slim(p), cut: p.image_url === `${PHOTOS}/hoodie.webp` ? CUT : null }));
  const label = resolveI18n(props.cta_label_i18n, locale);
  return (
    <PileDigClient
      word={resolveI18n(props.heading_i18n, locale)}
      found={resolveI18n(props.found_i18n, locale)}
      finds={finds}
      cta={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "pile_dig",
  category: "hero",
  name: { en: "Dig in the pile", ar: "نبّش بالكومة" },
  description: {
    en: "A pile of clothes with one of your pieces under it. The shopper pulls the clothes away until it comes up with its price tag, then digs for the next one.",
    ar: "كومة ملابس وجواها قطعة من عندك. الزبون يسحب القطع لحد ما تطلع بورقة سعرها، وبعدها ينبّش على غيرها.",
  },
  thumbnail: "/sections/pile_dig.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PileDigRender,
};

registerSection(definition);
export default definition;
