// =====================================================================
// Section — perfume_bottle
// =====================================================================
// A perfume store's opening: one giant bottle in the sun with the shop's
// own name on its label. The pump is the way through the shop: press it and
// the mist leaves a perfume on the wall. In the liquid float the materials
// the shop's own products name; touch one and the bottle sprays only the
// perfumes that have it.
// The photo on the wall is the merchant's as it is, never cut or tinted. A
// material no product mentions is not in the bottle.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../shared";
import { dropsOf, type Drop } from "./drops";
import { PerfumeBottleClient } from "./perfume_bottle.lazy";

const schema = z.object({
  /** The perfumes the pump goes through; the store's first ones when empty. */
  product_ids: z.array(z.string()).max(12),
  /** Under the shop's name on the label, until the first press. */
  hint_i18n: i18nStringSchema,
  /** Float the materials in the liquid. */
  show_drops: z.boolean(),
  drops_heading_i18n: i18nStringOptional,
  add_label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  product_ids: [],
  hint_i18n: { ar: "اضغط البخّاخ ويطلعلك عطر", en: "Press the pump for a perfume", ku: "پەمپەکە دابگرە" },
  show_drops: true,
  drops_heading_i18n: { ar: "شنو تحب تشم؟", en: "What do you like to smell?", ku: "حەزت لە چ بۆنێکە؟" },
  add_label_i18n: { ar: "ضيفه للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
};

const MOST = 12;
const DROPS = 6;
/** Two drops are not a choice; the liquid then stays clear. */
const FEWEST_DROPS = 3;

/** The perfumes in the bottle and the drops that lead to them: the ones
 *  most of them share first, so no drop is a dead end. */
export function fillBottle(props: Pick<Props, "product_ids" | "show_drops">, ctx: SectionRenderContext) {
  const locale = ctx.runtime.locale;
  const products = chooseProducts(props.product_ids, ctx, MOST).map((p) => ({ ...slim(p), drops: dropsOf(p, locale) }));
  const found = new Map<string, { drop: Drop; count: number }>();
  for (const drop of products.flatMap((p) => p.drops)) {
    const seen = found.get(drop.id);
    if (seen) seen.count += 1;
    else found.set(drop.id, { drop, count: 1 });
  }
  const drops = [...found.values()].sort((a, b) => b.count - a.count).slice(0, DROPS).map((f) => f.drop);
  return {
    products: products.map((p) => ({ ...p, drops: p.drops.map((d) => d.id) })),
    drops: props.show_drops && drops.length >= FEWEST_DROPS ? drops : [],
  };
}

function PerfumeBottleRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <PerfumeBottleClient
      shop={ctx.tenant.business_name}
      {...fillBottle(props, ctx)}
      hint={resolveI18n(props.hint_i18n, locale)}
      dropsHeading={resolveI18n(props.drops_heading_i18n, locale)}
      addLabel={resolveI18n(props.add_label_i18n, locale)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "perfume_bottle",
  category: "hero",
  name: { en: "Giant perfume bottle", ar: "قنينة العطر الكبيرة" },
  description: {
    en: "A giant bottle with your shop's name on its label. Pressing the pump sprays your perfumes one after the other, and the materials floating in it lead to the perfumes that have them.",
    ar: "قنينة عطر كبيرة عليها اسم متجرك. كل ضغطة على البخّاخ تطلع عطر من عطورك، والمكونات اللي تسبح بيها توصل الزبون للعطور اللي بيها هالمكوّن.",
  },
  thumbnail: "/sections/perfume_bottle.svg",
  valid_on: ["home"],
  // The notes a shop filled in lead to drops as well.
  needsProductAttributes: (raw) => (raw as { show_drops?: unknown } | null)?.show_drops !== false,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: PerfumeBottleRender,
};

registerSection(definition);
export default definition;
