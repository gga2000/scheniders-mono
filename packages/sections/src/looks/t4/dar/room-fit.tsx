// =====================================================================
// Section — room_fit
// =====================================================================
// «يوسع بمكانك؟»: the question people measure their wall for. A wall is
// drawn to scale with a tape along the floor, the shopper sets its width
// and stands the shop's pieces against it, and the answer is in
// centimetres. It uses only the sizes the merchant gave; with none, or on
// the page of a piece without one, it is not there.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { liveProducts, toTile } from "../shell/product-tile";
import type { FitPiece } from "./fit";
import { RoomFitClient } from "./room-fit.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** How many of the shop's measured pieces can be tried. */
  max_pieces: z.number().int().min(2).max(16),
  paint: z.enum(["accent", "dark", "light"]),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يوسع بمكانك؟", en: "Will it fit?", ku: "جێی دەبێتەوە؟" },
  max_pieces: 10,
  paint: "accent",
};

const measured = (p: Product): FitPiece | null =>
  p.dimensions?.height_cm ? { ...toTile(p), w: p.dimensions.width_cm, h: p.dimensions.height_cm } : null;

/** The pieces the shop gave a width and a height for, the page's own first. */
export function fitPieces(products: Product[], current: Product | undefined, max: number): FitPiece[] {
  const own = current ? measured(current) : null;
  if (current && !own) return [];
  const others = liveProducts(products).flatMap((p) => (p.id === current?.id ? [] : (measured(p) ?? [])));
  return [...(own ? [own] : []), ...others].slice(0, max);
}

function RoomFitRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = fitPieces(ctx.products, ctx.product, props.max_pieces);
  if (pieces.length === 0) return null;
  return (
    <RoomFitClient
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale)}
      pieces={pieces}
      start={pieces.slice(0, ctx.product ? 1 : 2).map((p) => p.id)}
      paint={props.paint}
      currentId={ctx.product?.id ?? null}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "room_fit",
  category: "products",
  name: { en: "Will it fit?", ar: "يوسع بمكانك؟" },
  description: {
    en: "A wall drawn to scale: the shopper sets its width and stands your pieces against it. Uses the sizes on your products.",
    ar: "حايط مرسوم بالقياس الحقيقي: الزبون يحدد عرضه ويحط القطع يمّه. ياخذ القياسات من منتجاتك.",
  },
  showsWhen: { en: "Needs a product with a width and a height.", ar: "يحتاج منتج عليه عرض وارتفاع.", at: "products", perProduct: true },
  thumbnail: "/sections/room_fit.svg",
  valid_on: ["home", "product"],
  schema,
  defaultProps,
  drawsSize: true,
  render: RoomFitRender,
};

registerSection(definition);
export default definition;
