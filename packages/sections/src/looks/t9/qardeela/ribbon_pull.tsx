// =====================================================================
// Section — ribbon_pull
// =====================================================================
// A gift shop's opening: one wrapped gift whose ribbon really comes undone.
// The shopper pulls its tail, the bow gives way, the lid flies off and a
// product of the shop comes up out of the box, with its name and price on
// the box's own front. It can be sent as a gift from there, and the next
// gift is tied up again in front of the shopper.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { giftProducts } from "../../../helpers/gift-items";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { RibbonPullClient } from "./ribbon_pull.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  button_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "جرّ القرديلة", en: "Pull the ribbon", ku: "قردێلەکە ڕابکێشە" },
  button_label_i18n: { ar: "هدية ثانية", en: "Another gift", ku: "دیارییەکی تر" },
  product_ids: [],
};

function RibbonPullRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <RibbonPullClient
      heading={resolveI18n(props.heading_i18n, locale)}
      another={resolveI18n(props.button_label_i18n, locale)}
      gifts={chooseProducts(props.product_ids, { ...ctx, products: giftProducts(ctx.products) }, 8).map(slim)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "ribbon_pull",
  category: "hero",
  name: { en: "Gift with a ribbon", ar: "هدية بقرديلة" },
  description: {
    en: "A wrapped gift. The shopper pulls the ribbon, the bow comes undone, the box opens and one of your products comes up.",
    ar: "هدية ملفوفة. الزبون يجرّ القرديلة وتنفتح العلبة ويطلع واحد من منتجاتك.",
  },
  thumbnail: "/sections/ribbon_pull.svg",
  valid_on: ["home", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: RibbonPullRender,
};

registerSection(definition);
export default definition;
