// =====================================================================
// Section — spec_bar
// =====================================================================
// The dark readout of the opening on the page of every product: its first
// numbers right under its photo. Over the name and the price the two are one
// tile (css.ts); anywhere else on the page it is a tile of its own. A product
// without details has none, and its name and price are the whole tile.
// =====================================================================

import { z } from "zod";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { flow, productSpecs } from "../kit";
import { firstDetails, inShopOrder } from "./first-details";
import { forReadout, Readout } from "./readout";

const schema = z.object({
  attribute_keys: firstDetails,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  attribute_keys: [],
};

function SpecBar({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const specs = ctx.product ? forReadout(inShopOrder(productSpecs(ctx.product, locale), props.attribute_keys)) : [];
  if (specs.length === 0) return null;
  return (
    <section className={flow(locale)}>
      <Readout specs={specs} className="vt-readout overflow-hidden rounded-[28px] bg-bk-ink text-bk-surface" />
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "spec_bar",
  category: "content",
  name: { en: "Key numbers", ar: "أهم الأرقام" },
  description: {
    en: "The product's first three details on a dark bar right under its photo, joined to its name and price.",
    ar: "أول ثلاث مواصفات للمنتج على شريط غامق جوّه صورته، ويا اسمه وسعره.",
  },
  showsWhen: { en: "Shows on products that have details, like the screen or the battery.", ar: "يظهر بالمنتجات اللي عليها مواصفات، مثل الشاشة والبطارية.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/spec_bar.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: SpecBar,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
