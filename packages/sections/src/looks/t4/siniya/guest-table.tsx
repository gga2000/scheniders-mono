// =====================================================================
// Section — guest_table
// =====================================================================
// «رتّب سفرتك»: the shopper sets a round table for their guests. Each tap
// puts one of the shop's sweets on it as a plate, the plates move round to
// make room, the middle keeps the total, and one button puts the whole
// table in the cart. A plate is one unit of the product, at its price.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isBoxProduct } from "../../../helpers/box";
import { liveProducts, toTile } from "../shell/product-tile";
import { GuestTableClient } from "./guest-table.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  /** How many of the shop's products can be served. */
  max_products: z.number().int().min(3).max(16),
  /** Plates already on the table when the page opens. */
  plates: z.number().int().min(0).max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "رتّب سفرتك", en: "Set your table", ku: "سفرەکەت بڕازێنەوە" },
  body_i18n: {
    ar: "اضغط على الحلو يصير على السفرة، واضغط عليه هناك ينشال.",
    en: "Tap a sweet to serve it, tap it on the table to take it off.",
    ku: "دەست لە شیرینییەک بدە بۆ سەر سفرە، لەوێ دەستی لێ بدە بۆ لابردنی.",
  },
  max_products: 10,
  plates: 5,
};

function GuestTableRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  // A plate is added as it is: sweets sold by size or as a box to fill are
  // chosen on their own page.
  const servable = liveProducts(ctx.products)
    .filter((p) => !isBoxProduct(p))
    .map(toTile)
    .filter((t) => t.left > 0 && !t.byVariant);
  const own = servable.find((t) => t.id === ctx.product?.id);
  if (ctx.product && !own) return null;
  const sweets = [...(own ? [own] : []), ...servable.filter((t) => t !== own)].slice(0, props.max_products);
  if (sweets.length < 2) return null;
  return (
    <GuestTableClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      sweets={sweets}
      start={sweets.slice(0, own ? 1 : props.plates).map((t) => t.id)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "guest_table",
  category: "products",
  name: { en: "Guests' table", ar: "سفرة الخطار" },
  description: {
    en: "A round table the shopper sets with your products, with the total in the middle and one button to add it all.",
    ar: "سفرة مدوّرة يرتبها الزبون من منتجاتك، المجموع بالنص وزر واحد يضيفها كلها.",
  },
  showsWhen: { en: "Needs 2 products in stock, sold without a choice of size.", ar: "يحتاج منتجين متوفرين، ينباعون بدون اختيار قياس.", at: "products", perProduct: true },
  thumbnail: "/sections/guest_table.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  render: GuestTableRender,
};

registerSection(definition);
export default definition;
