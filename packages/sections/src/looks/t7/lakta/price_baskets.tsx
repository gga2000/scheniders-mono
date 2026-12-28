// =====================================================================
// Section — price_baskets
// =====================================================================
// «شكد ويّاك؟», the first thing a bale shop's shopper works out. Three paper
// tags hang on a basket of clothes, each with an amount; the one that is
// tapped turns pink, and the basket throws up what that much money buys.
// Shaken, by the hand or its button, it throws up others.
//
// Every price is the product's own. The amounts are the merchant's, or are
// worked out from what the shop sells.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { chooseProducts, slim } from "../../t3/shared";
import { HANDFUL, amountsOf, within } from "./amounts";
import { PriceBasketsClient } from "./price_baskets.lazy";

/** Shakes before the first pieces come again. */
const SHAKES = 4;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Empty: three round sums, worked out from the shop's own prices. */
  amounts: z.array(z.object({ amount: z.number().int().min(250).max(100_000_000) })).max(3),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد ويّاك؟", en: "How much have you got?", ku: "چەندت پێیە؟" },
  amounts: [],
};

function PriceBasketsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const sold = chooseProducts([], ctx, ctx.products.length).filter((p) => p.id !== ctx.product?.id);
  const amounts = amountsOf(sold.map((p) => p.price), props.amounts.map((a) => a.amount));
  // With one amount there is nothing to ask.
  if (amounts.length < 2) return null;
  return (
    <PriceBasketsClient
      heading={resolveI18n(props.heading_i18n, locale)}
      baskets={amounts.map((a) => ({
        dinars: a.dinars,
        // A page that loaded part of the catalogue cannot count all of it.
        count: ctx.products_partial ? null : a.count,
        pieces: within(sold, a.dinars).slice(0, HANDFUL * SHAKES).map(slim),
      }))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "price_baskets",
  category: "products",
  name: { en: "How much have you got?", ar: "شكد ويّاك؟" },
  description: {
    en: "A basket of clothes with amounts on its tags. The shopper taps what he has on him and the basket throws up your pieces at that price or under.",
    ar: "سلّة ملابس عليها ورقات بيها مبالغ. الزبون يضغط على اللي وياه، والسلّة تطلّعله قطعك بهالسعر وأقل.",
  },
  thumbnail: "/sections/price_baskets.svg",
  valid_on: ["home", "category", "product", "search"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: PriceBasketsRender,
};

registerSection(definition);
export default definition;
