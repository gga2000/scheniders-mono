// =====================================================================
// Section — braid_set
// =====================================================================
// «جديلتج»: three products become one braid. Three loose locks hang down
// the wall; each product the shopper takes weaves a third of them, and the
// third one ties the end. One button puts what she took in the cart.
//
// Only things that can go straight in the cart are on it (in stock, sold as
// one thing), so the total under it is what the cart will say.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { BraidSetClient } from "./braid_set.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(9),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "جديلتج", en: "Your braid", ku: "کەزیەکەت" },
  body_i18n: { ar: "اختاري ثلاثة", en: "Pick three", ku: "سێیان هەڵبژێرە" },
  button_label_i18n: { ar: "ضيفيهن للسلة", en: "Add to cart", ku: "بیانخە ناو سەبەتە" },
  product_ids: [],
};

function BraidSetRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const things = chooseProducts(props.product_ids, ctx, Infinity)
    .map(slim)
    .filter((p) => p.quick)
    .slice(0, 9);
  if (things.length < 3) return null;
  return (
    <BraidSetClient
      heading={resolveI18n(props.heading_i18n, locale)}
      hint={resolveI18n(props.body_i18n, locale)}
      button={resolveI18n(props.button_label_i18n, locale)}
      places={[0, 1, 2].map((place) => things.filter((_, i) => i % 3 === place))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "braid_set",
  category: "products",
  name: { en: "Braid of three", ar: "جديلة من ثلاثة" },
  description: {
    en: "Three loose locks of hair. Every product the shopper picks weaves a third of the braid, and one button puts them all in the cart.",
    ar: "ثلاث خصل مفتوحة. كل منتج تختاره الزبونة يجدل ثلث الجديلة، وزر واحد يضيفهن كلهن للسلة.",
  },
  thumbnail: "/sections/braid_set.svg",
  valid_on: ["home", "category", "product"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: BraidSetRender,
};

registerSection(definition);
export default definition;
