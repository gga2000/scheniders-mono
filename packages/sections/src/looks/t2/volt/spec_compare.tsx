// =====================================================================
// Section — spec_compare
// =====================================================================
// Two products face to face: change either one and every number lines up
// against the other. Rows come from the products' own facts; a fact only
// one of them has shows a dash for the other, and a number that is clearly
// bigger gets a bar, never a "winner". On a product page the page's own
// product takes the first place. It opens on the two of one kind that say most
// about each other, and a shop with no such two (a phone and a tablet) shows
// nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { namesAKind } from "@scheniders/shared/category-kind";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import type { Product } from "../../../types";
import { productHref, productSpecs, showable } from "../kit";
import { areRivals, inCommon } from "./rivals";
import type { Contender } from "./spec_compare.client";
import { SpecCompareClient } from "./spec_compare.lazy";
import { Paint } from "../paint";
import { VOLT_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
  /** The products a shopper can pick from; empty = the ones in stock. */
  product_ids: z.array(z.string()).max(12),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "محتار بين اثنين؟", en: "Torn between two?", ku: "لە نێوان دوواندا ماویتەوە؟" },
  subheading_i18n: { ar: "حطهم جنب بعض وشوف الفرق", en: "Put them side by side and see", ku: "بیانخە تەنیشت یەک و جیاوازییەکە ببینە" },
  product_ids: [],
};

type Pair = readonly [Contender, Contender];

/** The first two with the most facts in common. */
const closest = (pairs: Pair[]): Pair | null =>
  pairs.reduce<Pair | null>((best, pair) => (best && inCommon(best[0].specs, best[1].specs) >= inCommon(pair[0].specs, pair[1].specs) ? best : pair), null);

/** The categories that say what a thing is: «عروض» holds a phone and a watch. */
const kindsIn = (ctx: SectionRenderContext): ReadonlySet<string> => new Set((ctx.categories ?? []).filter((c) => namesAKind(c.name)).map((c) => c.id));

function SpecCompare({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const picked = pickedProducts(props.product_ids, ctx);
  const pool = picked.length > 1 ? picked : showable(ctx.products);
  const list = ctx.product ? [ctx.product, ...pool.filter((p) => p.id !== ctx.product?.id)] : pool;
  const contenders = list
    .map((p): Contender => {
      const price = formatPriceParts(p.price, locale);
      return {
        id: p.id,
        name: cardName(p),
        image: p.image_url ?? "",
        href: productHref(p),
        amount: price.amount,
        currency: price.currency,
        specs: productSpecs(p, locale).slice(0, 8),
      };
    })
    .filter((c) => c.image && c.specs.length > 0)
    .slice(0, 12);
  const own = ctx.product ? contenders.filter((c) => c.id === ctx.product?.id) : contenders;
  const pairs = own.flatMap((a) => contenders.filter((b) => b !== a).map((b): Pair => [a, b]));
  const kinds = kindsIn(ctx);
  const kindOf = new Map(list.map((p: Product) => [p.id, p.category_id && kinds.has(p.category_id) ? p.category_id : p.id]));
  // A phone against a phone, never against a watch that happens to have a
  // screen and a battery too. What the merchant chose is compared in any case.
  const chosen = picked.length > 1;
  const start = closest(pairs.filter(([a, b]) => kindOf.get(a.id) === kindOf.get(b.id) && areRivals(a.specs, b.specs))) ?? (chosen ? closest(pairs) : null);
  if (!start) return null;
  return (
    <>
      <Paint look="volt" css={VOLT_PARTS} />
      <SpecCompareClient
        contenders={contenders}
        start={[start[0].id, start[1].id]}
        anyTwo={chosen}
        heading={resolveI18n(props.heading_i18n, locale)}
        sub={resolveI18n(props.subheading_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "spec_compare",
  anchor: "compare",
  category: "products",
  name: { en: "Compare two products", ar: "قارن بين منتجين" },
  description: {
    en: "The shopper puts two products side by side and every fact lines up.",
    ar: "الزبون يحط منتجين جنب بعض وكل معلومة تجي قبال الثانية.",
  },
  showsWhen: { en: "Needs 2 products of one category, with a photo and two details in common, or two you pick yourself.", ar: "يحتاج منتجين من نفس التصنيف، عليهم صورة وعندهم مواصفتين من نفس النوع، أو اثنين تختارهم انت.", at: "products" },
  thumbnail: "/sections/spec_compare.svg",
  valid_on: ["home", "category", "product"],
  schema,
  defaultProps,
  render: SpecCompare,
  needsProductAttributes: true,
  picks: picksFrom("product_ids"),
};

registerSection(definition);
export default definition;
