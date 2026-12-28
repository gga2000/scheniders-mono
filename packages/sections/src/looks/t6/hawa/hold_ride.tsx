// =====================================================================
// Section — hold_ride
// =====================================================================
// A bike shop's opening: «الشارع إلك». A black bike stands before a lime
// wall in the sun. The shopper holds the button: the wheels turn, the wall
// and the palm shadows go by, and the shop's products pass as posters. Let
// go and it rolls to a stop at the next one, with its name and price.
//
// Every product on the wall is a real link, laid out by the server; a tap
// is enough to move one poster on, so nobody has to hold.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { slim } from "../../t3/shared";
import { findFor } from "../find";
import { HoldRideClient } from "./hold_ride.lazy";

const schema = z.object({
  /** Painted on the wall where the ride starts. */
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** The word on the button that is held. */
  hold_label_i18n: i18nStringSchema,
  /** The posters along the wall. */
  product_ids: z.array(z.string()).max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "الشارع إلك", en: "Own the street", ku: "شەقام هی تۆیە" },
  body_i18n: { ar: "بايسكلات وسكوترات، توصلك للباب", en: "Bikes and scooters, to your door", ku: "پاسکیل و سکوتەر، تا بەر دەرگا" },
  hold_label_i18n: { ar: "دوس", en: "Ride", ku: "لێخوڕە" },
  product_ids: [],
};

/** What people come to this shop for, before its bells and locks. */
const BIKES = ["بايسكل", "بايسكلات", "دراجة", "سكوتر", "bike", "bicycle", "scooter", "ebike"];
const PARTS = ["قفل", "خوذة", "لايت", "ضوه", "منفاخ", "كفوف", "جرس", "سلة", "تاير", "ساعة", "حقيبة", "جنطة"];

function HoldRideRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const { products } = findFor(ctx, { ids: props.product_ids, words: BIKES, notFirst: PARTS, limit: 5 });
  return (
    <HoldRideClient
      heading={resolveI18n(props.heading_i18n, locale)}
      line={resolveI18n(props.body_i18n, locale)}
      label={resolveI18n(props.hold_label_i18n, locale)}
      products={products.map(slim)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "hold_ride",
  category: "hero",
  name: { en: "Hold to ride", ar: "دوس وامشي" },
  description: {
    en: "A bike along a sunny wall. The shopper holds the button, the wheels turn and the products pass as posters; let go and it stops at the next one.",
    ar: "بايسكل يمشي يم حايط بالشمس. الزبون يدوس الزر، العجلات تفتر والمنتجات تمر گدامه، ومن يهدّه يوگف عند اللي وراه.",
  },
  thumbnail: "/sections/hold_ride.svg",
  valid_on: ["home"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: HoldRideRender,
};

registerSection(definition);
export default definition;
