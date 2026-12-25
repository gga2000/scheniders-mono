// =====================================================================
// Section — box_stack (the Boxes opening)
// =====================================================================
// A tower of real shoe boxes, one per product, each with its label: the
// name and the price. One box is open: the pair stands on it, large, over
// the box's own label, where the size is picked and the piece goes in the
// bag. A tap on a closed box brings it forward and opens it, and the box
// that was open goes back in its place.
//
// Boxes hold the merchant's chosen products, else the store's first ones.
// Only pieces that can be bought today are shown, and a shop with nothing
// left shows its pieces as sold out. A closed box is a link to its piece,
// so the tower also works before the page's code has loaded.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { asPiece, type Piece } from "../piece";
import { BoxStackClient } from "./box_stack.lazy";
import { BoxesStyle } from "./skin";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  hint_i18n: i18nStringOptional,
  /** The button of a piece that is chosen on its own page. */
  cta_label_i18n: i18nStringOptional,
  /** The pieces in the boxes, the open one first. Empty = the store's first products. */
  manual_product_ids: z.array(z.string()),
  /** How many boxes there are, the open one with them. */
  limit: z.number().int().min(2).max(12),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "افتح العلبة", en: "Open the box", ku: "سندوقەکە بکەرەوە" },
  hint_i18n: {
    ar: "اضغط على أي علبة وشوف شنو بيها.",
    en: "Tap any box to see what is inside.",
    ku: "دەست لە هەر سندوقێک بدە و ببینە چی تێدایە.",
  },
  cta_label_i18n: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  manual_product_ids: [],
  limit: 5,
};

/** The pieces that can be bought, those with a photo first. */
function pickBoxes(props: Props, products: readonly Product[]): Piece[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const chosen = props.manual_product_ids.flatMap((id) => byId.get(id) ?? []);
  const pieces = (chosen.length > 0 ? chosen : products).filter((p) => !p.is_archived && !p.box_slots).map(asPiece);
  const here = pieces.filter((p) => !p.soldOut);
  const pool = here.length > 0 ? here : pieces;
  return [...pool.filter((p) => p.image), ...pool.filter((p) => !p.image)].slice(0, props.limit);
}

function BoxStackRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const boxes = pickBoxes(props, ctx.products);
  if (boxes.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <BoxesStyle />
      <BoxStackClient
        boxes={boxes}
        heading={resolveI18n(props.heading_i18n, locale)}
        hint={resolveI18n(props.hint_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale) || resolveI18n(defaultProps.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_stack",
  category: "hero",
  name: { en: "Tower of boxes", ar: "برج العلب" },
  description: {
    en: "A tower of shoe boxes with a label on each: tap one and it opens on the piece, its sizes and the button to buy it.",
    ar: "برج علب وعلى كل علبة ملصقها: اضغط وحدة وتنفتح على القطعة ومقاساتها وزر يضيفها للسلة.",
  },
  thumbnail: "/sections/box_stack.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BoxStackRender,
};

registerSection(definition);
export default definition;
