// =====================================================================
// Section — hero_color_field
// =====================================================================
// The Beauty opening: a full-width block of colour with one product
// floating in the middle, a huge faded word behind it, and its name, one
// line and price under it. Swiping sideways moves to the next product, and
// the colour, the word, the name and the price all change with it, because
// each slide carries its own. One round button opens the product; dots
// show where the shopper is.
//
// Products are real: the merchant picks 2 to 4, or the first buyable
// products with a photo stand in. The line under the name is the
// merchant's (per slide, or the product's own short description); with
// neither, there is no line. The colour is the product's tint
// (`helpers/product-tint`). Reduced motion: no bob, plain swipe.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { formatPrice } from "./helpers/format";
import { cardName } from "./helpers/product-name";
import { productTint } from "./helpers/product-tint";
import { unitsLeft } from "./helpers/stock";
import type { ColorSlide } from "./hero_color_field.client";
import { HeroColorFieldClient } from "./hero_color_field.lazy";

const schema = z.object({
  slides: z
    .array(
      z.object({
        product_id: z.string(),
        /** One line under the name ("تفتّح البشرة بأسبوعين"). */
        benefit_i18n: i18nStringOptional,
      }),
    )
    .max(4),
  cta_label_i18n: i18nStringSchema,
  show_price: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  slides: [],
  cta_label_i18n: { ar: "شوفي المنتج", en: "See the product", ku: "بەرهەمەکە ببینە" },
  show_price: true,
};

/** The word behind the product: the first word of its name. */
function bigWord(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function resolveColorSlides(props: Props, ctx: SectionRenderContext): ColorSlide[] {
  const locale = ctx.runtime.locale;
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const picked: Array<{ product: Product; benefit: string }> = props.slides
    .map((s) => ({ product: byId.get(s.product_id), benefit: resolveI18n(s.benefit_i18n, locale).trim() }))
    .filter((s): s is { product: Product; benefit: string } => s.product !== undefined && Boolean(s.product.image_url));
  const chosen =
    picked.length >= 2
      ? picked
      : ctx.products
          .filter((p) => p.image_url && unitsLeft(p) > 0)
          .slice(0, 3)
          .map((product) => ({ product, benefit: "" }));
  return chosen.map(({ product, benefit }) => {
    const name = cardName(product);
    return {
      id: product.id,
      href: `/products/${encodeURIComponent(product.slug ?? product.id)}`,
      name,
      word: bigWord(name),
      line: benefit || (product.short_description ?? "").trim(),
      price: props.show_price ? formatPrice(product.price, locale) : "",
      image: product.image_url ?? "",
      tint: productTint(product),
    };
  });
}

function HeroColorFieldRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const slides = resolveColorSlides(props, ctx);
  if (slides.length === 0) return null;
  return (
    <HeroColorFieldClient
      slides={slides}
      cta={resolveI18n(props.cta_label_i18n, ctx.runtime.locale)}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "hero_color_field",
  category: "hero",
  name: { en: "Colour field hero", ar: "افتتاحية بلون المنتج" },
  description: {
    en: "A full block of colour with your product floating in it. Swipe to the next product and the colour follows.",
    ar: "مساحة لون كاملة ومنتجك طاير بنصها. الزبون يسحب للمنتج اللي بعده ويتغير اللون وياه.",
  },
  thumbnail: "/sections/hero_color_field.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  // A merchant-picked tint lives on an attribute.
  needsProductAttributes: true,
  render: HeroColorFieldRender,
};

registerSection(definition);
export default definition;
