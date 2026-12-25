// =====================================================================
// Section — pack_list
// =====================================================================
// «لا تنسى»: the packing list before a trip. A lantern stands almost out in
// the dark; every thing the shopper ticks lights up on the list and turns
// the lantern up a little, until the whole sand is gold. One button puts
// all of it in the cart.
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
import { PackListClient } from "./pack_list.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "لا تنسى", en: "Don't forget", ku: "لەبیرت نەچێت" },
  body_i18n: { ar: "دوس على اللي تحتاجه", en: "Tap what you need", ku: "دەست لەوەی پێویستتە بدە" },
  button_label_i18n: { ar: "ضيفهن للسلة", en: "Add them to the cart", ku: "بیانخە ناو سەبەتە" },
  product_ids: [],
};

function PackListRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const things = chooseProducts(props.product_ids, ctx, ctx.products.length)
    .map(slim)
    .filter((p) => p.quick)
    .slice(0, 6);
  if (things.length < 2) return null;
  return (
    <PackListClient
      heading={resolveI18n(props.heading_i18n, locale)}
      hint={resolveI18n(props.body_i18n, locale)}
      button={resolveI18n(props.button_label_i18n, locale)}
      things={things}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "pack_list",
  category: "products",
  name: { en: "Packing list", ar: "لا تنسى" },
  description: {
    en: "A list of things to tick. Each one lights the lantern a little more, and one button puts them all in the cart.",
    ar: "قائمة أغراض يأشر عليها الزبون. كل غرض يضوي الفانوس أكثر، وزر واحد يضيفهن كلهن للسلة.",
  },
  thumbnail: "/sections/pack_list.svg",
  valid_on: ["home", "category", "product"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PackListRender,
};

registerSection(definition);
export default definition;
