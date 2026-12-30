// =====================================================================
// Section — wheel_size
// =====================================================================
// «شكد طولك؟»: the shopper rolls a wheel along the ground. It grows as it
// goes, their height stands on the wall in big numbers, and under it are
// the shop's own bikes with that wheel.
//
// Honest by construction: a bike is only shown for a height when its own
// name or its sizes say which wheel it has. For any other height the
// section names the wheel and offers to ask the shop.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { chooseProducts, slim } from "../../t3/shared";
import { wheelSizes } from "./fit";
import { WheelSizeClient } from "./wheel_size.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** The way to ask about the wheel on WhatsApp. */
  button_label_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد طولك؟", en: "How tall are you?", ku: "باڵات چەندە؟" },
  body_i18n: { ar: "دحرج العجلة", en: "Roll the wheel", ku: "تایەکە بسووڕێنە" },
  button_label_i18n: { ar: "اسألنا عن هالقياس", en: "Ask us about this size", ku: "لەسەر ئەم قەبارەیە بپرسە" },
};

function WheelSizeRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const label = resolveI18n(props.button_label_i18n, locale);
  const bikes = chooseProducts([], ctx, ctx.products.length)
    .map((p) => ({ product: slim(p), sizes: wheelSizes(p) }))
    .filter((b) => b.sizes.length > 0)
    .slice(0, 12);
  if (bikes.length === 0 && !(digits && label)) return null;
  return (
    <WheelSizeClient
      heading={resolveI18n(props.heading_i18n, locale)}
      line={resolveI18n(props.body_i18n, locale)}
      ask={digits && label ? { label, number: digits } : null}
      bikes={bikes}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "wheel_size",
  category: "products",
  name: { en: "How tall are you?", ar: "شكد طولك؟" },
  description: {
    en: "The shopper rolls a wheel along the ground, it grows with their height, and the bikes with that wheel size come up.",
    ar: "الزبون يدحرج عجلة عالگاع، تكبر على گد طوله، وتطلعله البايسكلات اللي بهالقياس.",
  },
  thumbnail: "/sections/wheel_size.svg",
  valid_on: ["home", "product", "category"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  render: WheelSizeRender,
};

registerSection(definition);
export default definition;
