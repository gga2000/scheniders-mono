// =====================================================================
// Section — hand_swatch
// =====================================================================
// «شوفيها على ايدج»: the shop's real shades swiped on a forearm, the way
// every counter tries them. The shopper picks the skin nearest hers and
// taps a shade for its name and price. On a product's own page the arm
// wears that product's colours only.
//
// Honest by construction: every swipe is a colour the merchant set up on a
// real product, in stock. Without two of those the section draws nothing,
// and a small line says a screen's colour is near, not exact.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { cardName } from "../../../helpers/product-name";
import { productAxes } from "../../../helpers/variant-axes";
import { picksFrom } from "../../../helpers/picked-products";
import { chooseProducts, productHref } from "../../t3/shared";
import { HandSwatchClient } from "./hand_swatch.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** Products with colours; the first ones that have them when empty. */
  product_ids: z.array(z.string()).max(4),
  button_label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شوفيها على ايدج", en: "See it on skin", ku: "لەسەر دەستت بیبینە" },
  body_i18n: { ar: "اللون عالشاشة تقريبي.", en: "Colours on a screen are close, not exact.", ku: "ڕەنگ لەسەر شاشە نزیکە." },
  product_ids: [],
  button_label_i18n: { ar: "أريد هاي الدرجة", en: "I want this shade", ku: "ئەم پلەیەم دەوێت" },
};

/** As many swipes as an arm holds side by side. */
const SWIPES = 5;

function swatches(p: Product) {
  const colours = (productAxes(p).colour?.values ?? []).filter((c) => c.available).slice(0, SWIPES);
  return { id: p.id, name: cardName(p), href: productHref(p), price: p.price, compare: p.compare_at_price ?? null, colours: colours.map(({ label, hex }) => ({ label, hex })) };
}

export type SwatchSet = ReturnType<typeof swatches>;

function HandSwatchRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const here = ctx.runtime.page_id === "product" ? ctx.product : undefined;
  const from = here ? [here] : props.product_ids.length > 0 ? chooseProducts(props.product_ids, ctx, 4) : ctx.products;
  const sets = from.map(swatches).filter((s) => s.colours.length > 1).slice(0, 4);
  if (sets.length === 0) return null;
  return (
    <HandSwatchClient
      heading={resolveI18n(props.heading_i18n, locale)}
      note={resolveI18n(props.body_i18n, locale)}
      sets={sets}
      buttonLabel={here ? "" : resolveI18n(props.button_label_i18n, locale)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "hand_swatch",
  category: "products",
  name: { en: "Shades on a hand", ar: "الدرجات على الإيد" },
  description: {
    en: "The colours of your products swiped on a forearm in three skin tones. The shopper taps a shade for its name and price. Needs products sold in colours.",
    ar: "ألوان منتجاتك ممسوحة على إيد بثلاث درجات بشرة. الزبونة تدوس على الدرجة ويطلع اسمها وسعرها. يحتاج منتجات بيها ألوان.",
  },
  thumbnail: "/sections/hand_swatch.svg",
  valid_on: ["home", "product", "category", "about"],
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: HandSwatchRender,
};

registerSection(definition);
export default definition;
