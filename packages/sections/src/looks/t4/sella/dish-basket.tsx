// =====================================================================
// Section — dish_basket
// =====================================================================
// «شنو نطبخ اليوم؟»: the merchant names a few dishes and what goes in
// them; each ingredient finds its product in the shop, the shopper unticks
// what is already at home, and one button takes the rest. Only dishes this
// shop can really sell most of are shown, and on a product's page only the
// ones that use it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { DishBasketClient } from "./dish-basket.lazy";
import { ingredientsOf, isCookable } from "./dishes";
import { listItems } from "./list-items";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** What the dish stands on. */
  image_url: z.string().describe("image"),
  wide_image_url: z.string().describe("image"),
  dishes: z
    .array(
      z.object({
        name_i18n: i18nStringSchema,
        /** What goes in it, with commas between: «عدس، ليمون، زيت». */
        ingredients_i18n: i18nStringSchema,
        image_url: z.string().describe("image"),
      }),
    )
    .max(8),
});

export type Props = z.infer<typeof schema>;

const photo = (name: string) => `/example-products/looks/t4_sella/dish-${name}.webp`;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو نطبخ اليوم؟", en: "What are we cooking?", ku: "ئەمڕۆ چی لێ بنێین؟" },
  image_url: "/example-products/looks/t4_sella/cloth.webp",
  wide_image_url: "/example-products/looks/t4_sella/cloth-wide.webp",
  dishes: [
    {
      name_i18n: { ar: "مخلمة", en: "Makhlama", ku: "مەخلەمە" },
      ingredients_i18n: { ar: "بيض، طماطة، خضرة، زيت، صمون", en: "Eggs, Tomatoes, Herbs, Oil, Bread", ku: "هێلکە، تەماتە، سەوزە، زەیت، سەموون" },
      image_url: photo("makhlama"),
    },
    {
      name_i18n: { ar: "شوربة عدس", en: "Lentil soup", ku: "شۆربای نیسک" },
      ingredients_i18n: { ar: "عدس، ليمون، زيت، صمون", en: "Lentils, Lemons, Oil, Bread", ku: "نیسک، لیمۆ، زەیت، سەموون" },
      image_url: photo("lentil-soup"),
    },
    {
      name_i18n: { ar: "زلاطة", en: "Chopped salad", ku: "زەڵاتە" },
      ingredients_i18n: { ar: "طماطة، خيار، خضرة، ليمون", en: "Tomatoes, Cucumbers, Herbs, Lemons", ku: "تەماتە، خەیار، سەوزە، لیمۆ" },
      image_url: photo("salad"),
    },
    {
      name_i18n: { ar: "ريوك", en: "Breakfast", ku: "نانی بەیانی" },
      ingredients_i18n: { ar: "بيض، لبن، صمون، شاي، خيار", en: "Eggs, Yoghurt, Bread, Tea, Cucumbers", ku: "هێلکە، ماست، سەموون، چا، خەیار" },
      image_url: photo("breakfast"),
    },
  ],
};

function DishBasketRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = listItems(ctx.products);
  const dishes = props.dishes
    .map((d) => ({
      name: resolveI18n(d.name_i18n, locale),
      image: d.image_url,
      ingredients: ingredientsOf(d.ingredients_i18n, resolveI18n(d.ingredients_i18n, locale), items),
    }))
    .filter((d) => d.name && isCookable(d.ingredients, ctx.product?.id ?? null));
  if (dishes.length === 0) return null;
  return (
    <DishBasketClient
      heading={resolveI18n(props.heading_i18n, locale)}
      dishes={dishes}
      cloth={props.image_url}
      wideCloth={props.wide_image_url}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "dish_basket",
  category: "products",
  name: { en: "What are we cooking?", ar: "شنو نطبخ اليوم؟" },
  description: {
    en: "Name a few dishes and their ingredients; the shopper unticks what is at home and adds the rest in one tap.",
    ar: "اكتب كم أكلة ومكوناتها، الزبون يشيل اللي عنده بالبيت ويضيف الباقي بضغطة وحدة.",
  },
  showsWhen: { en: "Needs a dish with half of its ingredients or more among your products.", ar: "يحتاج أكلة نص مكوناتها أو أكثر من منتجاتك.", at: "products", perProduct: true },
  thumbnail: "/sections/dish_basket.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: DishBasketRender,
};

registerSection(definition);
export default definition;
