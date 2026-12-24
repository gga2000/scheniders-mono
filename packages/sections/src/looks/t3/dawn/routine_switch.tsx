// =====================================================================
// Section — routine_switch
// =====================================================================
// A beauty store's opening: one place photographed by day and by night. A
// tap lets the sun go down on it and the whole store follows. Under it, the
// routine for that time as real products in the order they are used, and
// one button that puts all of them in the cart.
// The merchant picks each routine's products and names the steps; until
// then the store's first products fill both.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { chooseProducts, slim, wideOf } from "../shared";
import type { Routine } from "./routine_switch.client";
import { RoutineSwitchClient } from "./routine_switch.lazy";

const step = z.object({
  product_id: z.string(),
  /** What the step is («غسول», «سيروم»). */
  step_i18n: i18nStringOptional,
});

const schema = z.object({
  morning_image_url: urlString,
  evening_image_url: urlString,
  /** The same two photos in landscape, for a computer. */
  morning_image_wide_url: urlString.optional(),
  evening_image_wide_url: urlString.optional(),
  morning_heading_i18n: i18nStringSchema,
  evening_heading_i18n: i18nStringSchema,
  morning_sub_i18n: i18nStringOptional,
  evening_sub_i18n: i18nStringOptional,
  morning_steps: z.array(step).max(5),
  evening_steps: z.array(step).max(5),
  /** The colours of the page follow the time of day. */
  tint_page: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  morning_image_url: "/example-products/looks/t3_dawn/hero-dawn.webp",
  evening_image_url: "/example-products/looks/t3_dawn/hero-dusk.webp",
  morning_image_wide_url: "/example-products/looks/t3_dawn/hero-dawn-wide.webp",
  evening_image_wide_url: "/example-products/looks/t3_dawn/hero-dusk-wide.webp",
  morning_heading_i18n: { ar: "صباح بشرتج", en: "Good morning, skin", ku: "بەیانیت باش" },
  evening_heading_i18n: { ar: "مساء بشرتج", en: "Good night, skin", ku: "شەوت شاد" },
  morning_sub_i18n: { ar: "خفيف وسريع، قبل ما تطلعين", en: "Light and quick, before you leave", ku: "ڕۆتینی بەیانی" },
  evening_sub_i18n: { ar: "هسه وقتج، على راحتج", en: "Take your time tonight", ku: "ڕۆتینی ئێوارە" },
  morning_steps: [],
  evening_steps: [],
  tint_page: true,
};

export function resolveRoutines(props: Props, ctx: SectionRenderContext): { morning: Routine; evening: Routine } {
  const locale: LocaleCode = ctx.runtime.locale;
  const build = (steps: Props["morning_steps"], fallback: string[]): Routine["steps"] => {
    const products = chooseProducts(steps.length > 0 ? steps.map((s) => s.product_id) : fallback, ctx, 5);
    return products.map((p) => ({
      ...slim(p),
      step: resolveI18n(steps.find((s) => s.product_id === p.id)?.step_i18n, locale).trim(),
    }));
  };
  const first = chooseProducts([], ctx, 8).map((p) => p.id);
  // Six products or more: the first four, then the first with the rest.
  const evening = first.length >= 6 ? [first[0], ...first.slice(4)].slice(0, 4) : first.slice(0, 4);
  return {
    morning: {
      image: props.morning_image_url,
      imageWide: wideOf(props.morning_image_url, props.morning_image_wide_url),
      heading: resolveI18n(props.morning_heading_i18n, locale),
      sub: resolveI18n(props.morning_sub_i18n, locale),
      steps: build(props.morning_steps, first.slice(0, 4)),
    },
    evening: {
      image: props.evening_image_url,
      imageWide: wideOf(props.evening_image_url, props.evening_image_wide_url),
      heading: resolveI18n(props.evening_heading_i18n, locale),
      sub: resolveI18n(props.evening_sub_i18n, locale),
      steps: build(props.evening_steps, evening),
    },
  };
}

function RoutineSwitchRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { morning, evening } = resolveRoutines(props, ctx);
  return <RoutineSwitchClient morning={morning} evening={evening} tintPage={props.tint_page} locale={ctx.runtime.locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "routine_switch",
  category: "hero",
  name: { en: "Morning and evening routine", ar: "روتين الصبح والليل" },
  description: {
    en: "The same photo by day and by night: one tap and the store turns to evening, with the routine for that time and one button to add it all.",
    ar: "نفس الصورة بالنهار وبالليل: ضغطة وحدة ويصير المتجر بألوان المسا، ويطلع روتين هالوقت بزر يضيفه كله.",
  },
  thumbnail: "/sections/routine_switch.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: RoutineSwitchRender,
};

registerSection(definition);
export default definition;
