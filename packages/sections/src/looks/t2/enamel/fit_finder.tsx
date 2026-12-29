// =====================================================================
// Section — fit_finder
// =====================================================================
// «How wide is your space?»: the shopper drags the gap between two
// cupboards, and only what fits in it stays. Built from the sizes on the
// products: one with a size is enough, it fits or it does not.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { shownSize } from "../../../helpers/fit-scale";
import { formatPrice } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { productHref, showable } from "../kit";
import type { FitItem } from "./fit_finder.client";
import { FitFinderClient } from "./fit_finder.lazy";
import { Paint } from "../paint";
import { ENAMEL_PARTS, ROOM } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد المكان عندك؟", en: "How wide is your space?", ku: "شوێنەکەت چەند پانە؟" },
  subheading_i18n: { ar: "حرّك المؤشر، ونعرض لك اللي يدخل بيه", en: "Move the slider and see what fits", ku: "نیشاندەرەکە بجوڵێنە و ئەوەی جێی دەبێتەوە ببینە" },
};

/** A phone shows 190 cm of the kitchen: the widest piece that leaves a cupboard in view on either side of it. */
const WIDEST_CM = 165;

function FitFinder({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const items = showable(ctx.products)
    .flatMap((p): FitItem[] => {
      const size = shownSize(p, undefined)?.size;
      return size && size.width_cm <= WIDEST_CM && p.image_url
        ? [{ id: p.id, name: cardName(p), href: productHref(p), price: formatPrice(p.price, locale), image: p.image_url, width: size.width_cm, height: size.height_cm }]
        : [];
    })
    .sort((a, b) => b.width - a.width || b.height - a.height)
    .slice(0, 24);
  if (items.length === 0) return null;
  return (
    <>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <Paint look="enamel-room" css={ROOM} />
      <FitFinderClient items={items} locale={locale} heading={resolveI18n(props.heading_i18n, locale).trim()} sub={resolveI18n(props.subheading_i18n, locale).trim()} />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "fit_finder",
  category: "products",
  name: { en: "What fits my space", ar: "شنو يدخل بمكاني" },
  description: {
    en: "The shopper sets the width of the space and sees what fits, from the size on each product.",
    ar: "الزبون يحدد عرض المكان ويشوف شنو يدخل بيه، من قياسات كل منتج.",
  },
  showsWhen: { en: "Needs a product with a photo, a width and a height.", ar: "يحتاج منتج عليه صورة وعرض وارتفاع.", at: "products" },
  thumbnail: "/sections/fit_finder.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  drawsSize: true,
  render: FitFinder,
  needsFullCatalogue: true,
};

registerSection(definition);
export default definition;
