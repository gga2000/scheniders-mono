// =====================================================================
// Section — outfit_builder
// =====================================================================
// The shop as an outfit the shopper dresses: two or three strips stacked
// like a flip book cut across the waist and the ankle. Each strip swipes
// by itself, the running total follows, and one button puts the whole
// outfit in the bag once every piece has its size.
//
// Real only: the pieces are the store's own products that can be bought
// today, the total is the plain sum of their prices, and a size is only
// offered when a real variant has it. Two or three products stand together
// as one picture with nothing to swipe, one product is one plate, and none
// renders nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts } from "../../../helpers/picked-products";
import { OutfitBuilderClient } from "./outfit_builder.lazy";
import { kitWord } from "../words";
import { MAX_STRIPS, resolveStrips, stripPicks } from "./pieces";
import { outfitString } from "./strings";
import { OutfitStyle } from "./skin";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  add_label_i18n: i18nStringOptional,
  /** Top to bottom. Each may name a category; empty shares the products out. */
  strips: z.array(z.object({ category_slug: z.string().optional() })).min(1).max(MAX_STRIPS),
  show_shuffle: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "لبّس طقمك", en: "Get dressed", ku: "جلەکەت ڕێکبخە" },
  add_label_i18n: { ar: "ضيف الطقم", en: "Add outfit", ku: "جلەکە زیاد بکە" },
  strips: [{}, {}, {}],
  show_shuffle: true,
};

function OutfitBuilderRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const own = pickedProducts(stripPicks(props, undefined, ctx), ctx);
  const strips = resolveStrips(props.strips, {
    products: [...new Map([...ctx.products, ...own].map((p) => [p.id, p])).values()],
    categories: ctx.categories,
    membership: ctx.category_product_ids,
    first: ctx.product,
  });
  // One product is no outfit: its own page has already shown it.
  if (strips.length === 0 || (strips.length === 1 && ctx.product)) return null;
  const locale = ctx.runtime.locale;
  const single = strips.length === 1;
  const still = strips.every((list) => list.length < 2);
  // The default lines speak of swiping an outfit; with nothing to swipe
  // they would be false. Words the merchant wrote stay as written.
  const heading = resolveI18n(props.heading_i18n, locale);
  const swipeLine = heading === resolveI18n(defaultProps.heading_i18n, locale);
  const addLabel = resolveI18n(props.add_label_i18n, locale) || resolveI18n(defaultProps.add_label_i18n, locale);
  const outfitLabel = addLabel === resolveI18n(defaultProps.add_label_i18n, locale);
  return (
    <>
      <OutfitStyle />
      <OutfitBuilderClient
        strips={strips}
        heading={still && swipeLine ? outfitString(single ? "one" : "together", locale) : heading}
        // The home page opens on it, so its line is that page's title.
        lead={ctx.runtime.page_id === "home"}
        addLabel={single && outfitLabel ? kitWord("add_one", locale) : addLabel}
        showShuffle={props.show_shuffle}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "outfit_builder",
  category: "hero",
  name: { en: "Dress the outfit", ar: "لبّس الطقم" },
  description: {
    en: "Three strips the shopper swipes to match a top, a bottom and shoes, with one total and one button.",
    ar: "ثلاث صفوف يسحبها الزبون حتى يرتّب القطعة الفوق والجوّه والحذاء، بمجموع واحد وزر واحد.",
  },
  thumbnail: "/sections/outfit_builder.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  picks: stripPicks,
  render: OutfitBuilderRender,
};

registerSection(definition);
export default definition;
