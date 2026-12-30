// =====================================================================
// Section — stove_knob
// =====================================================================
// «شكد ميزانيتك؟»: one gas burner and its knob. The further the shopper
// turns it, the higher the flame and the sum they want to spend, and the
// best three things within that sum stand over the fire.
//
// The sums come from the shop's own prices, or from the merchant. Only
// things that can be bought now are shown, and never above the sum.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, slim } from "../../t3/shared";
import { budgetsOf, within } from "./budget";
import { StoveKnobClient } from "./stove_knob.lazy";

/** Room over the fire. */
const SHOWN = 3;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** The sums, in dinars; the shop's own prices make them when empty. */
  amounts: z.array(z.number().int().positive()).max(5),
  product_ids: z.array(z.string()).max(40),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد ميزانيتك؟", en: "What's your budget?", ku: "بودجەکەت چەندە؟" },
  body_i18n: { ar: "دوّر الزر", en: "Turn the knob", ku: "دوگمەکە بسوڕێنە" },
  amounts: [],
  product_ids: [],
};

function StoveKnobRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const things = chooseProducts(props.product_ids, ctx, Infinity).map(slim);
  const marksAt = (sums: readonly number[]) => sums.map((sum) => ({ sum, products: within(things, sum, SHOWN) })).filter((m) => m.products.length > 0);
  // Sums of the merchant's own that buy nothing leave the knob to its own.
  const own = marksAt([...new Set(props.amounts)].sort((a, b) => a - b));
  const marks = own.length > 0 ? own : marksAt(budgetsOf(things.map((p) => p.price)));
  if (marks.length === 0) return null;
  return <StoveKnobClient heading={resolveI18n(props.heading_i18n, locale)} hint={resolveI18n(props.body_i18n, locale)} marks={marks} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "stove_knob",
  category: "products",
  name: { en: "Fire and budget", ar: "النار والميزانية" },
  description: {
    en: "A gas burner and its knob. The more the shopper turns it, the higher the flame and the sum, and the best things within that sum come up.",
    ar: "عين طباخ وزرها. كل ما يدوّر الزبون الزر تعلى النار ويزيد المبلغ، ويطلعله أحسن شي بهالمبلغ.",
  },
  thumbnail: "/sections/stove_knob.svg",
  valid_on: ["home", "category", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: StoveKnobRender,
};

registerSection(definition);
export default definition;
