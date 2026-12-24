// =====================================================================
// Section — basket_list
// =====================================================================
// The shopping list, on paper over a photo of the market. The shopper
// writes a thing per line (or pastes the list someone sent them), every
// line finds its product and price as it is written, and one button puts
// the lot in the cart. A thing the shop does not have says so.
//
// The suggested words are taken from the shop's own products, so none of
// them leads nowhere.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { isBoxProduct } from "../../../helpers/box";
import { liveProducts, toTile } from "../shell/product-tile";
import { BasketListClient } from "./basket-list.lazy";
import type { ListItem } from "./match-list";

/** Enough for a neighbourhood shop, small enough for the page. */
const MAX_ITEMS = 400;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  placeholder_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** How many of the shop's products are offered as ready words. */
  suggestions: z.number().int().min(0).max(8),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اكتب مسواكك", en: "Write your list", ku: "لیستەکەت بنووسە" },
  placeholder_i18n: { ar: "طماطة، خبز، بيض…", en: "Tomatoes, bread, eggs…", ku: "تەماتە، نان، هێلکە…" },
  image_url: "/example-products/looks/t4_sella/crates.webp",
  suggestions: 5,
};

/** The word people would write for a product: its name without the size. */
export function plainWord(name: string): string {
  const words = name.split(/\s+/);
  const size = words.findIndex((w) => /\d/.test(w));
  return words.slice(0, Math.min(2, size > 0 ? size : words.length)).join(" ");
}

function BasketListRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const items = liveProducts(ctx.products)
    .filter((p) => !isBoxProduct(p))
    .slice(0, MAX_ITEMS)
    .map((p): ListItem => ({ ...toTile(p), words: [p.name, p.display_name ?? "", p.brand ?? ""].join(" ") }));
  const tries = [...new Set(items.filter((i) => i.left > 0 && !i.byVariant).map((i) => plainWord(i.name)))];
  return (
    <BasketListClient
      heading={resolveI18n(props.heading_i18n, locale)}
      placeholder={resolveI18n(props.placeholder_i18n, locale)}
      photo={props.image_url}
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
    en: "The shopper writes or pastes a shopping list; each line finds its product and one button adds them all.",
    ar: "الزبون يكتب أو يلصق قائمة المسواك، كل سطر يلگه منتجه وسعره، وزر واحد يضيفهم كلهم.",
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
