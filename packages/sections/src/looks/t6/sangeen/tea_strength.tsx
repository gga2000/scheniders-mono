// =====================================================================
// Section — tea_strength
// =====================================================================
// A tea and coffee shop's opening: «شلون تحب چايك؟». One glass of tea
// photographed three times in the same place, light, medium and strong. A
// slide along the bar pours one into the next, the word on the wall
// changes with it, and so do the page's colours and the products under it.
// The merchant can pick each strength's products; until then they are
// found by name, and a shop with none simply shows its first products
// under a plain title.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { slim, wideOf } from "../../t3/shared";
import { findFor } from "../find";
import { STRENGTHS, type Strength } from "./strength";
import type { TeaLevel } from "./tea_strength.client";
import { TeaStrengthClient } from "./tea_strength.lazy";

const level = z.object({
  /** The one word on the wall («سنكين»). */
  big_word_i18n: i18nStringSchema,
  /** The title over its products. */
  shelf_heading_i18n: i18nStringOptional,
  image_url: urlString,
  /** The same photo in landscape, for a computer. */
  image_wide_url: urlString.optional(),
  product_ids: z.array(z.string()).max(6),
});

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Lightest first. */
  levels: z.array(level).min(3).max(3),
  /** The page's colours follow the tea. */
  page_follows: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const shot = (name: string) => ({
  image_url: `/example-products/looks/t6_sangeen/hero-${name}.webp`,
  image_wide_url: `/example-products/looks/t6_sangeen/hero-${name}-wide.webp`,
  product_ids: [],
});

const defaultProps: Props = {
  heading_i18n: { ar: "شلون تحب چايك؟", en: "How do you like your tea?", ku: "چات چۆن پێ خۆشە؟" },
  levels: [
    { ...shot("light"), big_word_i18n: { ar: "خفيف", en: "Light", ku: "کاڵ" }, shelf_heading_i18n: { ar: "للي يحبه خفيف", en: "For a light glass", ku: "بۆ چای کاڵ" } },
    { ...shot("medium"), big_word_i18n: { ar: "وسط", en: "Medium", ku: "مامناوەند" }, shelf_heading_i18n: { ar: "للي يحبه وسط", en: "Right in the middle", ku: "بۆ چای مامناوەند" } },
    { ...shot("strong"), big_word_i18n: { ar: "سنكين", en: "Strong", ku: "تۆخ" }, shelf_heading_i18n: { ar: "للي يحبه سنكين", en: "For a strong one", ku: "بۆ چای تۆخ" } },
  ],
  page_follows: true,
};

/** What shops call the things people drink at each strength. */
const WORDS: Record<Strength, string[]> = {
  light: ["اخضر", "بابونج", "اعشاب", "زهورات", "ياسمين", "نعناع", "كركديه", "ابيض", "green", "chamomile", "herbal", "jasmine", "mint", "white tea"],
  medium: ["سيلاني", "هيل", "ايرل", "نومي", "دارجيلنغ", "كرك", "ceylon", "cardamom", "earl grey", "darjeeling", "karak", "lime"],
  strong: ["سنكين", "اسبريسو", "تركية", "تركي", "غامق", "غامقة", "گهوة", "قهوة", "espresso", "turkish", "dark roast", "coffee", "assam"],
};
/** In the same shop, but nothing to do with how strong it is. */
const NOT_A_DRINK = ["كوب", "كوبات", "استكان", "استكانات", "دلة", "ماكنة", "مكينة", "طقم", "فلتر", "فلاتر", "mug", "cup", "glass", "set", "machine", "grinder", "filter"];

export function resolveLevels(props: Props, ctx: SectionRenderContext): TeaLevel[] {
  const locale = ctx.runtime.locale;
  // A shop that puts in one photo of its own shows it at every strength.
  const middle = props.levels[1] ?? props.levels[0];
  return STRENGTHS.flatMap((strength, i) => {
    const l = props.levels[i];
    if (!l) return [];
    const image = l.image_url || middle.image_url;
    const found = findFor(ctx, { ids: l.product_ids, words: WORDS[strength], not: NOT_A_DRINK, limit: 6 });
    return {
      strength,
      word: resolveI18n(l.big_word_i18n, locale),
      image,
      imageWide: wideOf(image, l.image_url ? l.image_wide_url : middle.image_wide_url),
      heading: found.sure ? resolveI18n(l.shelf_heading_i18n, locale) : "",
      products: found.products.map(slim),
    };
  });
}

function TeaStrengthRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  return (
    <TeaStrengthClient
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale)}
      levels={resolveLevels(props, ctx)}
      tintPage={props.page_follows}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "tea_strength",
  category: "hero",
  name: { en: "How strong is your tea", ar: "شلون تحب چايك" },
  description: {
    en: "One glass of tea in three strengths. The shopper slides from light to strong: the photo, the page's colours and the products under it follow.",
    ar: "استكان چاي بثلاث درجات. الزبون يسحب من الخفيف للسنكين، والصورة وألوان الصفحة والمنتجات تتغير وياه.",
  },
  thumbnail: "/sections/tea_strength.svg",
  valid_on: ["home"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("levels", "product_ids"),
  render: TeaStrengthRender,
};

registerSection(definition);
export default definition;
