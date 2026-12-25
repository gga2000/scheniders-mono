// =====================================================================
// Section — cup_count
// =====================================================================
// «شكد استكان؟»: eight real glasses on a table. Tap the fifth and five of
// them fill; under them, how much tea, how much water and how long to
// brew it. The amounts per glass are the shop's own numbers, and the tea
// is as strong as the shopper left it in the opening.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { CupCountClient } from "./cup_count.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** Dry tea for one glass, in grams, by strength. */
  grams_light: z.number().min(0.5).max(20),
  grams_medium: z.number().min(0.5).max(20),
  grams_strong: z.number().min(0.5).max(20),
  /** Water for one glass, in millilitres. */
  water_ml: z.number().int().min(20).max(500),
  /** Brewing time in minutes. */
  minutes: z.number().int().min(1).max(60),
  button_label_i18n: i18nStringOptional,
  button_href: z.string().optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد استكان؟", en: "How many glasses?", ku: "چەند پیاڵە؟" },
  body_i18n: { ar: "دوس على الاستكانات ونحسبلك الچاي والماي.", en: "Tap the glasses and we work out the tea and the water.", ku: "دەست لە پیاڵەکان بدە." },
  grams_light: 1.5,
  grams_medium: 2,
  grams_strong: 3,
  water_ml: 100,
  minutes: 10,
  button_label_i18n: { ar: "شوف الچاي", en: "See the tea", ku: "چاکان ببینە" },
  button_href: "/products",
};

function CupCountRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <CupCountClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      grams={{ light: props.grams_light, medium: props.grams_medium, strong: props.grams_strong }}
      waterMl={props.water_ml}
      minutes={props.minutes}
      button={props.button_href ? { label: resolveI18n(props.button_label_i18n, locale), href: props.button_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "cup_count",
  category: "content",
  name: { en: "How many glasses", ar: "شكد استكان" },
  description: {
    en: "Eight glasses of tea seen from above. The shopper taps how many, and reads how much tea and water to use and how long to brew.",
    ar: "ثمن استكانات من فوك. الزبون يدوس شكد يريد، ويطلعله شكد چاي وماي وشكد يخدّره.",
  },
  thumbnail: "/sections/cup_count.svg",
  valid_on: ["home", "product", "category", "about"],
  schema,
  defaultProps,
  render: CupCountRender,
};

registerSection(definition);
export default definition;
