// =====================================================================
// Section — product_size
// =====================================================================
// The product on its own page, standing at its real size against a tiled
// wall: the tiles are the ruler, a room door stands beside anything tall,
// and the small ones sit on a cupboard. Drawn from the size the merchant
// entered on the product or on its size option; without one it shows
// nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { shownSize } from "../../../helpers/fit-scale";
import { Paint } from "../paint";
import { ENAMEL_PARTS } from "./css";
import { ProductSizeWall } from "./product_size.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد ياخذ مكان؟", en: "How much room it takes", ku: "چەند شوێن دەگرێت؟" },
};

function ProductSize({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p?.image_url || !shownSize(p, undefined)) return null;
  const { locale } = ctx.runtime;
  return (
    <>
      <Paint look="enamel" css={ENAMEL_PARTS} />
      <ProductSizeWall
        piece={{ id: p.id, image_url: p.image_url, options: p.options, dimensions: p.dimensions }}
        heading={resolveI18n(props.heading_i18n, locale).trim()}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_size",
  category: "content",
  name: { en: "At its real size", ar: "بحجمه الحقيقي" },
  description: {
    en: "The product against a tiled wall at its real size, beside a door if it is tall. Needs the size on the product.",
    ar: "المنتج كدام حايط كاشي بحجمه الحقيقي، ويمه باب إذا طويل. يحتاج قياس المنتج.",
  },
  showsWhen: { en: "Shows on products that have a photo and a height.", ar: "يظهر بالمنتجات اللي عليها صورة وارتفاع.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/product_size.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  drawsSize: true,
  render: ProductSize,
};

registerSection(definition);
export default definition;
