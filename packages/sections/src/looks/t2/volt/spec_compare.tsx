// =====================================================================
// Section — spec_compare
// =====================================================================
// Two products face to face: change either one and every number lines up
// against the other. Rows come from the products' own facts; a fact only
// one of them has shows a dash for the other, and a number that is clearly
// bigger gets a bar, never a "winner". On a product page the page's own
// product takes the first place. It opens on the two that say most about each
// other, and a shop with no such two (a phone and a case) shows nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { productHref, productSpecs, showable } from "../kit";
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

/** Facts two products must have in common to be worth comparing, unless the
 *  merchant chose the products. */
const IN_COMMON = 2;

const inCommon = (a: Contender, b: Contender): number => a.specs.filter((s) => b.specs.some((x) => x.key === s.key)).length;

/** The first two with the most facts in common. */
function closest(first: Contender[], all: Contender[]): { pair: [Contender, Contender]; facts: number } | null {
  return first
    .flatMap((a) => all.filter((b) => b !== a).map((b) => ({ pair: [a, b] as [Contender, Contender], facts: inCommon(a, b) })))
    .reduce<{ pair: [Contender, Contender]; facts: number } | null>((best, x) => (best && best.facts >= x.facts ? best : x), null);
}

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
  const start = closest(own, contenders);
  if (!start || (picked.length < 2 && start.facts < IN_COMMON)) return null;
  return (
    <>
      <Paint look="volt" css={VOLT_PARTS} />
      <SpecCompareClient
        contenders={contenders}
        start={[start.pair[0].id, start.pair[1].id]}
        heading={resolveI18n(props.heading_i18n, locale)}
        sub={resolveI18n(props.subheading_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "spec_compare",
  category: "products",
  name: { en: "Compare two products", ar: "قارن بين منتجين" },
  description: {
    en: "The shopper puts two products side by side and every fact lines up.",
    ar: "الزبون يحط منتجين جنب بعض وكل معلومة تجي قبال الثانية.",
  },
  showsWhen: { en: "Needs 2 products with a photo and two details in common.", ar: "يحتاج منتجين عليهم صورة، وعندهم مواصفتين من نفس النوع.", at: "products" },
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
