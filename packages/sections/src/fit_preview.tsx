// =====================================================================
// Section — fit_preview («تجي ببيتك؟»)
// =====================================================================
// The Showroom product page's answer to "will it fit my home?": the
// piece's photo standing on a floor line next to a 170 cm person, both
// at one scale taken from the piece's real width and height. The button
// beside the heading draws the width line under the piece and the height
// line beside it with their numbers, and the depth under the frame.
// Picking a size that has its own size redraws it. Labelled "approximate
// preview"; kept to the product page's column on a wide screen.
//
// Real only: the size is the merchant's (products.dimensions_json, or a
// size option's own cm); without a width and a height the section renders
// nothing. Never a guessed scale.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { shownSize } from "./helpers/fit-scale";
import { cardName } from "./helpers/product-name";
import { FitPreviewClient } from "./fit_preview.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "تجي ببيتك؟", en: "Will it fit?", ku: "جێی دەبێتەوە؟" },
};

function FitPreviewRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  // Nothing to draw without a real width and height, before or after a pick.
  if (!product || !shownSize(product, undefined)) return null;
  return (
    <FitPreviewClient
      product={product}
      name={cardName(product)}
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale)}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "fit_preview",
  category: "products",
  name: { en: "Will it fit?", ar: "تجي ببيتك؟" },
  description: {
    en: "The piece drawn to scale next to a 170 cm person, with its width, depth and height. Shows only when the product has its size.",
    ar: "القطعة مرسومة بقياسها جنب شخص طوله 170 سم، ويا العرض والعمق والارتفاع. تطلع بس إذا المنتج بيه قياسه.",
  },
  thumbnail: "/sections/fit_preview.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  drawsSize: true,
  render: FitPreviewRender,
};

registerSection(definition);
export default definition;
