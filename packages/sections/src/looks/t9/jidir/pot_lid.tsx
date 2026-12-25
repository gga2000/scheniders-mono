// =====================================================================
// Section — pot_lid
// =====================================================================
// A kitchen shop's opening: one pot on the fire, its lid hopping on the
// steam. The shopper takes the lid off, a dish comes up out of the pot, and
// under it stands the thing in the shop that it is cooked with. Another
// dish is one tap away.
//
// Honest by construction: a product stands under a dish only when the
// merchant chose it, or when its own name has the word he gave the dish.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { say, slim } from "../../t3/shared";
import { findFor } from "../../t6/find";
import { PotLidClient } from "./pot_lid.lazy";

const dish = z.object({
  name_i18n: i18nStringSchema,
  image_url: urlString,
  /** Words, with a comma between them, that the name of its product has. */
  match_words: z.string().max(120),
  product_ids: z.array(z.string()).max(1),
});

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringSchema,
  dishes: z.array(dish).min(1).max(8),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const PHOTOS = "/example-products/looks/t9_jidir";
const cooked = (photo: string, ar: string, en: string, ku: string, match_words: string): z.infer<typeof dish> => ({
  name_i18n: { ar, en, ku },
  image_url: `${PHOTOS}/dish-${photo}.webp`,
  match_words,
  product_ids: [],
});

const defaultProps: Props = {
  heading_i18n: { ar: "شنو نطبخ اليوم؟", en: "What are we cooking?", ku: "ئەمڕۆ چی لێبنێین؟" },
  body_i18n: { ar: "اللي تحتاجه", en: "What it takes", ku: "ئەوەی پێویستە" },
  button_label_i18n: { ar: "شيل الغطا", en: "Lift the lid", ku: "قەپاخەکە هەڵبگرە" },
  dishes: [
    cooked("dolma", "دولمة", "Dolma", "یاپراخ", "جدر، قدر، pot"),
    cooked("eggs", "مخلمة", "Makhlama", "هێلکە و تەماتە", "طاوة، مقلاة، pan"),
    cooked("kebab", "كباب", "Kebab", "کەباب", "سچين، سچاچين، سكين، سكاكين، knife"),
    cooked("soup", "شوربة عدس", "Lentil soup", "شۆربای نیسک", "خلاط، blender"),
    cooked("rice", "تمن وبامية", "Rice and okra", "برنج و بامیە", "مواعين، صحون، plates"),
    cooked("cake", "كيكة", "Cake", "کێک", "فرن، قالب، oven"),
  ],
  cta_label_i18n: { ar: "شوف كل الأغراض", en: "See everything", ku: "هەمووی ببینە" },
  cta_href: "/products",
};

function PotLidRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  const dishes = props.dishes.map((d) => {
    const words = d.match_words.split(/[,،]/).map((w) => w.trim()).filter(Boolean);
    const found = findFor(ctx, { ids: d.product_ids, words, limit: 1, least: 1 });
    const first = found.sure ? found.products[0] : undefined;
    return { name: resolveI18n(d.name_i18n, locale), image: d.image_url, product: first ? slim(first) : null };
  });
  return (
    <PotLidClient
      heading={resolveI18n(props.heading_i18n, locale)}
      needs={resolveI18n(props.body_i18n, locale)}
      lift={resolveI18n(props.button_label_i18n, locale)}
      another={say(locale, "غيرها", "Another dish")}
      dishes={dishes}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "pot_lid",
  category: "hero",
  name: { en: "Pot with a lid", ar: "الجدر وغطاه" },
  description: {
    en: "A pot with steam under its lid. The shopper lifts the lid, a dish comes up, and under it the product it is cooked with.",
    ar: "جدر يطلع منه بخار. الزبون يشيل الغطا وتطلع أكلة، وجواها المنتج اللي تنطبخ بيه.",
  },
  thumbnail: "/sections/pot_lid.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: PotLidRender,
};

registerSection(definition);
export default definition;
