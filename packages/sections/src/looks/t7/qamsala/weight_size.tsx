// =====================================================================
// Section — weight_size
// =====================================================================
// «شكد وزنك؟», the question every order of men's clothes starts with. A
// bathroom scale in hard sun; the shopper turns its dial to his weight, the
// label under it says his size, and the shop's own pieces that are in stock
// in that size lie beside it. The size is remembered on his phone and shown
// on every card after that.
//
// Which weight wears which size is the merchant's own table, and the label
// says «تقريباً». On a product's page the section speaks of that product,
// and stays away when its sizes are not in the table.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { chooseProducts, slim } from "../../t3/shared";
import { HEAVIEST, LIGHTEST, sizesOf } from "./sizes";
import { WeightSizeClient } from "./weight_size.lazy";
import { finished } from "../finished";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  result_i18n: i18nStringSchema,
  /** Where the dial stands at first. */
  weight_kg: z.number().int().min(LIGHTEST).max(HEAVIEST),
  /** Each size and the weight it is worn up to. */
  sizes: z.array(z.object({ size: z.string().trim().max(12), up_to_kg: z.number().int().min(LIGHTEST).max(200) })).min(1).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد وزنك؟", en: "What do you weigh?", ku: "کێشت چەندە؟" },
  result_i18n: { ar: "مقاسك تقريباً", en: "Your size, about", ku: "قەبارەکەت نزیکەی" },
  weight_kg: 76,
  sizes: [
    { size: "S", up_to_kg: 62 },
    { size: "M", up_to_kg: 72 },
    { size: "L", up_to_kg: 82 },
    { size: "XL", up_to_kg: 94 },
    { size: "2XL", up_to_kg: 108 },
  ],
};

function WeightSizeRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const table = finished(props.sizes, (s) => s.size !== "", defaultProps.sizes);
  const own = ctx.product ? sizesOf(ctx.product, table) : null;
  if (own?.length === 0) return null;
  const pieces = chooseProducts([], ctx, ctx.products.length)
    .filter((p) => p.id !== ctx.product?.id)
    .map((p) => ({ product: slim(p), sizes: sizesOf(p, table).filter((s) => s.available).map((s) => s.size) }))
    .filter((p) => p.sizes.length > 0)
    .slice(0, 24);
  return (
    <WeightSizeClient
      heading={resolveI18n(props.heading_i18n, locale)}
      result={resolveI18n(props.result_i18n, locale)}
      start={props.weight_kg}
      table={table}
      pieces={pieces}
      own={own && ctx.product ? { id: ctx.product.id, sizes: own } : null}
      number={digits || null}
      tenantId={ctx.tenant.id}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "weight_size",
  category: "products",
  name: { en: "What do you weigh?", ar: "شكد وزنك؟" },
  description: {
    en: "The shopper turns a scale to his weight and reads his size, with your pieces in stock in it. You set which weight wears which size.",
    ar: "الزبون يفتر الميزان على وزنه ويعرف مقاسه، وتطلعله قطعك الموجودة بهالمقاس. إنت تحدد كل مقاس لي حد شكد كيلو.",
  },
  thumbnail: "/sections/weight_size.svg",
  valid_on: ["home", "product", "category"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: WeightSizeRender,
};

registerSection(definition);
export default definition;
