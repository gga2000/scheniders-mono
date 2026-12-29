// =====================================================================
// Section — zip_open
// =====================================================================
// A bag shop's opening: a leather bag shut with a brass zip, one word
// pressed into it. The shopper pulls the zip down, the leather bends away
// tooth by tooth, and inside stands one of the shop's own pieces with its
// price. Put it in the cart and the bag zips up again.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { ZipOpenClient } from "./zip_open.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "افتح", en: "Open", ku: "بیکەرەوە" },
  button_label_i18n: { ar: "ضيفها للسلة", en: "Add to cart", ku: "بیخە سەبەتەکە" },
  product_ids: [],
};

function ZipOpenRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const things = chooseProducts(props.product_ids, ctx, 8).map(slim);
  if (things.length === 0) return null;
  return <ZipOpenClient word={resolveI18n(props.heading_i18n, locale)} button={resolveI18n(props.button_label_i18n, locale)} things={things} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "zip_open",
  category: "hero",
  name: { en: "Bag with a zip", ar: "جنطة بسحّاب" },
  description: {
    en: "A leather bag shut with a zip, with one word on it. The shopper pulls the zip open and finds one of your products inside.",
    ar: "جنطة جلد مسدودة بسحّاب وعليها كلمة. الزبون يفتح السحّاب ويلگى جواها واحد من منتجاتك.",
  },
  thumbnail: "/sections/zip_open.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: ZipOpenRender,
};

registerSection(definition);
export default definition;
