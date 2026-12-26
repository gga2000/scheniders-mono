// =====================================================================
// Section — gift_box
// =====================================================================
// An open gift box seen from above. The shopper taps things of the shop and
// they fall into the tissue paper, making room for each other; one button
// puts the lid on and all of them in the cart. The sum under the box is what
// they cost: the box is a picture, nothing is charged or promised for it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { GiftBoxClient } from "./gift_box.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "رتّب هديتك", en: "Put a gift together", ku: "دیارییەکەت ڕێکبخە" },
  body_i18n: { ar: "اختار أكثر من شي", en: "Pick a few things", ku: "چەند شتێک هەڵبژێرە" },
  button_label_i18n: { ar: "ضيفها كلها للسلة", en: "Add them all to the cart", ku: "هەمووی زیاد بکە بۆ سەبەتە" },
  product_ids: [],
};

function GiftBoxRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const things = chooseProducts(props.product_ids, ctx, Infinity)
    .map(slim)
    .filter((p) => p.quick)
    .slice(0, 12);
  if (things.length < 2) return null;
  return (
    <GiftBoxClient
      heading={resolveI18n(props.heading_i18n, locale)}
      hint={resolveI18n(props.body_i18n, locale)}
      button={resolveI18n(props.button_label_i18n, locale)}
      things={things}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "gift_box",
  category: "products",
  name: { en: "Box to fill", ar: "علبة تنترس" },
  description: {
    en: "An open gift box from above. The shopper taps products and they drop into it; one button closes the lid and puts them all in the cart.",
    ar: "علبة هدية مفتوحة من فوك. الزبون يدوس على المنتجات وتنزل بيها، وزر واحد يسد الغطا ويضيفها كلها للسلة.",
  },
  thumbnail: "/sections/gift_box.svg",
  valid_on: ["home", "category", "product"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: GiftBoxRender,
};

registerSection(definition);
export default definition;
