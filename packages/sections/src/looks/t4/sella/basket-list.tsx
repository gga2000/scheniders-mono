// =====================================================================
// Section — basket_list
// =====================================================================
// The opening: one photo, a few words and a field that takes the shopping
// list. The shopper writes a thing at a time (or pastes the list someone
// sent them), each finds its product and price as it is written, and one
// button puts the lot in the cart. A thing the shop does not have says so.
//
// The suggested words are taken from the shop's own products, so none of
// them leads nowhere.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { BasketListClient } from "./basket-list.lazy";
import { listItems } from "./list-items";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  placeholder_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  wide_image_url: z.string().describe("image"),
  /** How many of the shop's products are offered as ready words. */
  suggestions: z.number().int().min(0).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "طازج لباب بيتك", en: "Fresh, to your door", ku: "تازە، بۆ بەر دەرگات" },
  placeholder_i18n: { ar: "اكتب مسواكك: طماطة، بيض…", en: "Write your list: tomatoes, eggs…", ku: "لیستەکەت بنووسە: تەماتە، هێلکە…" },
  image_url: "/example-products/looks/t4_sella/hero.webp",
  wide_image_url: "/example-products/looks/t4_sella/hero-wide.webp",
  suggestions: 3,
};

/** The word people would write for a product: its name without the size. */
export function plainWord(name: string): string {
  const words = name.split(/\s+/);
  const size = words.findIndex((w) => /\d/.test(w));
  return words.slice(0, Math.min(2, size > 0 ? size : words.length)).join(" ");
}

function BasketListRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = listItems(ctx.products);
  const tries = [...new Set(items.filter((i) => i.left > 0 && !i.byVariant).map((i) => plainWord(i.name)))];
  return (
    <BasketListClient
      heading={resolveI18n(props.heading_i18n, locale)}
      placeholder={resolveI18n(props.placeholder_i18n, locale)}
      photo={props.image_url}
      widePhoto={props.wide_image_url}
      items={items}
      tries={tries.slice(0, props.suggestions)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "basket_list",
  category: "hero",
  name: { en: "Shopping list", ar: "قائمة المسواك" },
  description: {
    en: "One large photo with a field the shopper writes a shopping list in; each thing finds its product and one button adds them all.",
    ar: "صورة كبيرة وخانة يكتب بيها الزبون مسواكه، كل شي يلگه منتجه وسعره، وزر واحد يضيفهم كلهم.",
  },
  thumbnail: "/sections/basket_list.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: BasketListRender,
};

registerSection(definition);
export default definition;
