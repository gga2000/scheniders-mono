// =====================================================================
// Section — kids_buy
// =====================================================================
// The Kids product page's buy panel: who it suits, the size row with the
// size for the visit's chosen age suggested from the store's own chart,
// gift wrap when the store wraps, and add to cart. The same panel the age
// grid's sheet opens, so a shared link buys the same way.
// =====================================================================

import { z } from "zod";
import { activeSizeCharts, giftWrapPrice } from "@scheniders/shared";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { toKidsItem } from "./helpers/kids-items";
import { KidsBuyClient } from "./kids_buy.client";

const schema = z.object({
  /** The «يناسب من سنتين إلى 8 سنين» line above the sizes. */
  show_ages: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_ages: true };

function KidsBuyRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  if (!product) return null;
  const commerce = ctx.tenant.store_config_v2?.commerce;
  return (
    <KidsBuyClient
      item={toKidsItem(product)}
      charts={activeSizeCharts(commerce?.size_charts)}
      wrapPrice={giftWrapPrice(commerce?.gift_wrap)}
      locale={ctx.runtime.locale}
      showAges={props.show_ages}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "kids_buy",
  category: "products",
  name: { en: "Kids buy panel", ar: "شراء منتج أطفال" },
  description: {
    en: "The ages it suits, the size for the child's age from your size chart, gift wrap, and add to cart.",
    ar: "الأعمار اللي يناسبها، القياس حسب عمر الطفل من جدول قياساتك، التغليف، والإضافة للسلة.",
  },
  thumbnail: "/sections/kids_buy.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: KidsBuyRender,
};

registerSection(definition);
export default definition;
