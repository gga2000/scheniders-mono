// =====================================================================
// Section — box_builder
// =====================================================================
// «سوّي علبتك» — the shopper picks a box size, taps pieces into its
// slots (tap a filled slot to take one out, or «كمّلها إلي» for an even
// mix), and adds the full box to the order at the box's own price. Two
// boxes with different contents are two cart lines.
//
// Real only: a box is a product the merchant marked with a piece count
// (products.box_slots) and a piece category (box_category_id); the pieces
// are that category's products. Sold-out pieces show greyed and cannot go
// in. With no box that has a piece to offer, the section renders nothing.
// The checkout server checks every box line again (count, category, live,
// not sold out) and prices it as the box product.
// =====================================================================

import { z } from "zod";
import { resolveI18n, MAX_BOX_SLOTS } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { cardName } from "./helpers/product-name";
import { BoxBuilderClient } from "./box_builder.lazy";
import type { BoxSize } from "./box_builder.client";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  /** Offer «كمّلها إلي», which fills the empty slots with an even mix. */
  show_finish: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "سوّي علبتك", en: "Build your box", ku: "قوتووەکەت دروست بکە" },
  sub_i18n: { ar: "اختار الحجم، وعبّيها باللي تحبه.", en: "Pick a size and fill it with what you like.", ku: "قەبارەیەک هەڵبژێرە و پڕی بکە." },
  show_finish: true,
};

function isBox(p: Product): boolean {
  return typeof p.box_slots === "number" && p.box_slots >= 1 && p.box_slots <= MAX_BOX_SLOTS && !!p.box_category_id;
}

function soldOut(p: Product): boolean {
  return p.stock_quantity - p.reserved_quantity <= 0;
}

/** The boxes on offer, each with the pieces of its own category. */
export function resolveBoxes(ctx: SectionRenderContext): BoxSize[] {
  const live = ctx.products.filter((p) => !p.is_archived && p.is_visible !== false);
  // Every box the store sells, smallest first.
  const boxes = live.filter(isBox).sort((a, b) => (a.box_slots ?? 0) - (b.box_slots ?? 0));
  const sizes: BoxSize[] = [];
  for (const box of boxes) {
    const category = box.box_category_id;
    if (!category) continue;
    // Membership first (a product is in up to six categories), the primary
    // category as well, in the store's own order.
    const members = new Set(ctx.category_product_ids?.[category] ?? []);
    const pieces = live
      .filter((p) => !isBox(p) && (members.has(p.id) || p.category_id === category))
      .map((p) => ({ id: p.id, name: cardName(p), image: p.image_url ?? null, soldOut: soldOut(p) }));
    if (!pieces.some((p) => !p.soldOut)) continue;
    sizes.push({
      id: box.id,
      name: cardName(box),
      slots: box.box_slots ?? 0,
      price: box.price,
      image: box.image_url ?? null,
      soldOut: soldOut(box),
      pieces,
    });
  }
  return sizes;
}

function BoxBuilderRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const sizes = resolveBoxes(ctx);
  if (sizes.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <BoxBuilderClient
      sizes={sizes}
      heading={resolveI18n(props.heading_i18n, locale)}
      sub={resolveI18n(props.sub_i18n, locale)}
      showFinish={props.show_finish}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_builder",
  category: "products",
  name: { en: "Build your own box", ar: "سوّي علبتك" },
  description: {
    en: "The shopper picks a box size and taps pieces into it, then adds the full box at the box's price.",
    ar: "الزبون يختار حجم العلبة ويعبّيها قطعة قطعة، وبعدين يضيفها للطلب بسعر العلبة.",
  },
  thumbnail: "/sections/box_builder.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: BoxBuilderRender,
};

registerSection(definition);
export default definition;
