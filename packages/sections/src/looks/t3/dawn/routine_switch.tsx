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
import { named } from "../../../helpers/named";
import { picksFrom } from "../../../helpers/picked-products";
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

// What a routine is made of, in its order, by the words shops name it with.
const CLEANSER = ["غسول", "منظف", "cleanser", "face wash"];
const TONER = ["تونر", "toner"];
const SERUM = ["سيروم", "serum"];
const SUNSCREEN = ["واقي شمس", "واقي الشمس", "sunscreen", "spf"];
const CREAM = ["كريم", "مرطب", "cream", "moisturizer"];
const LAST = ["زيت", "بلسم", "oil", "balm"];
const MORNING = [CLEANSER, TONER, SERUM, SUNSCREEN];
const EVENING = [CLEANSER, SERUM, CREAM, LAST];
/** Named with a routine's word, but not for the face. */
const ELSEWHERE = ["شعر", "hair", "جسم", "body", "اساس", "foundation"];

/** The shop's own products for each step of a routine. Only the name is
 *  read: a cream's description says «بعد الغسول» too. */
function findSteps(kinds: string[][], ctx: SectionRenderContext): string[] {
  const elsewhere = named(ELSEWHERE);
  const sunscreen = named(SUNSCREEN);
  const free = chooseProducts([], ctx, ctx.products.length).filter((p) => !elsewhere(p.name));
  const found: string[] = [];
  for (const kind of kinds) {
    const is = named(kind);
    // «كريم واقي شمس» is the morning's last step, never the night cream.
    const hit = free.find((p) => !found.includes(p.id) && is(p.name) && (kind === SUNSCREEN || !sunscreen(p.name)));
    if (hit) found.push(hit.id);
  }
  return found;
}

export function resolveRoutines(props: Props, ctx: SectionRenderContext): { morning: Routine; evening: Routine } {
  const locale: LocaleCode = ctx.runtime.locale;
  // The merchant's steps, else the ones their products are named for. A shop
  // with neither shows its first products, and nobody calls those a routine.
  const build = (steps: Props["morning_steps"], kinds: string[][]): Pick<Routine, "steps" | "ordered"> => {
    const found = steps.length > 0 ? steps.map((s) => s.product_id) : findSteps(kinds, ctx);
    const ordered = found.length >= 2 || steps.length > 0;
    return {
      ordered,
      steps: chooseProducts(ordered ? found : [], ctx, ordered ? 5 : 4).map((p) => ({
        ...slim(p),
        step: resolveI18n(steps.find((s) => s.product_id === p.id)?.step_i18n, locale).trim(),
      })),
    };
  };
  return {
    morning: {
      image: props.morning_image_url,
      imageWide: wideOf(props.morning_image_url, props.morning_image_wide_url),
      heading: resolveI18n(props.morning_heading_i18n, locale),
      sub: resolveI18n(props.morning_sub_i18n, locale),
      ...build(props.morning_steps, MORNING),
    },
    evening: {
      image: props.evening_image_url,
      imageWide: wideOf(props.evening_image_url, props.evening_image_wide_url),
      heading: resolveI18n(props.evening_heading_i18n, locale),
      sub: resolveI18n(props.evening_sub_i18n, locale),
      ...build(props.evening_steps, EVENING),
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
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: (raw) => [...picksFrom("morning_steps", "product_id")(raw), ...picksFrom("evening_steps", "product_id")(raw)],
  render: RoutineSwitchRender,
};

registerSection(definition);
export default definition;
