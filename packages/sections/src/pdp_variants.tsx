// =====================================================================
// Section — pdp_variants
// =====================================================================
// Variant selector for the PDP (size / colour / generic options). The
// section reads variants from `ctx.product.variants` when present and
// degrades to null when the product has no variant set. Four layouts
// are supported: chunky buttons (default), colour swatches, a dropdown,
// or "axes" (one row per option) — picked via the `layout` prop in the
// editor.
// =====================================================================

import { z } from "zod";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { PdpVariantsRender } from "./pdp_variants.lazy";
import { VariantAxes } from "./pdp_variants.axes.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  /** "axes": one row per option (colour swatches, then size chips), for
   *  products whose variants carry their option values (clothing). A
   *  product without them falls back to the buttons. */
  layout: z.enum(["buttons", "swatches", "dropdown", "axes"]),
  show_oos: z.boolean(),
  /** "axes": the low-stock line shows at or under this many. */
  low_stock_threshold: z.number().int().min(1).max(99).optional(),
  /** "axes": a colour that has its own photo shows it instead of a dot. */
  colour_photos: z.boolean().optional().catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  layout: "buttons",
  show_oos: true,
};

/** The flat buttons, handed the client context only (no catalogue lists
 *  written into the page). */
const Buttons = withClientContext(PdpVariantsRender);

/** "axes" needs variants that carry their option values; anything else
 *  (and a product sold without them) keeps the flat buttons. */
function PdpVariantsSection({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  const hasAxes = product?.variants?.some((v) => v.option_values && Object.keys(v.option_values).length > 0);
  if (props.layout === "axes" && product && hasAxes) {
    return (
      <VariantAxes
        product={product}
        locale={ctx.runtime.locale}
        lowStockThreshold={props.low_stock_threshold ?? 3}
        colourPhotos={props.colour_photos === true}
      />
    );
  }
  return <Buttons props={props.layout === "axes" ? { ...props, layout: "buttons" } : props} ctx={ctx} />;
}

const definition: SectionDefinition<Props> = {
  type: "pdp_variants",
  category: "page",
  name: { en: "Variant picker", ar: "اختيار الخيار" },
  description: {
    en: "Variant selector (size, colour, etc.) with four layouts.",
    ar: "اختيار خيار المنتج (مقاس، لون، إلخ) بأربع طرق عرض.",
  },
  showsWhen: { en: "Shows on products sold in choices, such as colour or size.", ar: "يظهر بالمنتجات اللي إلها خيارات مثل اللون والقياس.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/pdp_variants.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PdpVariantsSection,
};

registerSection(definition);
export default definition;
