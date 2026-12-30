// =====================================================================
// Section — hand_spans
// =====================================================================
// «كم شبر؟», the way a mother here has always measured a child: hand over
// hand up his side. Every tap puts one more hand on the wall and the bear
// grows to it; the ears under him say his height and the size he wears, and
// the shop's own pieces in that size lie beside it.
//
// Which height wears which size is the merchant's own table, and the words
// say «تقريباً». On a product's page the section speaks of that product, and
// stays away when its sizes are not in the table.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { chooseProducts, slim } from "../../t3/shared";
import { HandSpansClient } from "./hand_spans.lazy";
import { FEWEST, MOST, SPAN, sizesOf, spansIn } from "./kid-size";
import { finished } from "../finished";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** The child measured first, in centimetres. */
  height_cm: z.number().int().min(FEWEST * SPAN).max(MOST * SPAN),
  /** Each size and the height it is worn up to. */
  sizes: z.array(z.object({ size: z.string().trim().max(12), up_to_cm: z.number().int().min(40).max(200) })).min(1).max(10),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "كم شبر؟", en: "How many spans?", ku: "چەند بستە؟" },
  height_cm: 100,
  sizes: [
    { size: "0-1", up_to_cm: 76 },
    { size: "1-2", up_to_cm: 90 },
    { size: "3-4", up_to_cm: 104 },
    { size: "5-6", up_to_cm: 116 },
    { size: "7-8", up_to_cm: 128 },
    { size: "9-10", up_to_cm: 140 },
    { size: "11-12", up_to_cm: 152 },
    { size: "13-14", up_to_cm: 164 },
  ],
};

function HandSpansRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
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
    <HandSpansClient
      heading={resolveI18n(props.heading_i18n, locale)}
      start={spansIn(props.height_cm)}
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
  type: "hand_spans",
  category: "products",
  name: { en: "How many hand spans?", ar: "كم شبر؟" },
  description: {
    en: "The shopper measures a child in hand spans beside a bear that grows, and reads the size, with your pieces in stock in it. You set which height wears which size.",
    ar: "الأم تقيس طفلها بالشبر يم دب يكبر وياها، ويطلعلها مقاسه وقطعك الموجودة بيه. إنت تحدد كل مقاس لي حد شكد سنتيمتر.",
  },
  thumbnail: "/sections/hand_spans.svg",
  valid_on: ["home", "product", "category"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: HandSpansRender,
};

registerSection(definition);
export default definition;
