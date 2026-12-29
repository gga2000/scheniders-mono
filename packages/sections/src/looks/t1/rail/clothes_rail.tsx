// =====================================================================
// Section — clothes_rail (the abaya shop's opening)
// =====================================================================
// A brass rail on a plaster wall in hard sun, and the shop's pieces on it,
// edge on, the way clothes hang in a shop. The shopper slides the rail: the
// clothes swing past, and the one she stops at turns to face her with its
// name, its price and the button that puts it in the bag.
//
// The pieces are the ones the merchant picked, else the newest in stock. The
// server draws them standing, each a plain link, so the scene also works
// before the page's code has loaded. A shop's own photo hangs there as a
// print on the clips of a brass hanger, a piece without a photo as a card.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { asPiece, type Piece } from "../piece";
import { ClothesRailClient } from "./clothes_rail.lazy";
import { RailStyle } from "./skin";

const MOST = 8;

const schema = z.object({
  headline_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces on the rail, the one in front first; empty = the newest in stock. */
  product_ids: z.array(z.string()).max(MOST).optional(),
  /** How many pieces hang when the shop picked none itself. */
  limit: z.number().int().min(1).max(MOST).catch(MOST),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "قلّبي على راحتچ", en: "Take your time", ku: "بە ئارەزووی خۆت" },
  cta_label_i18n: { ar: "ضيفيها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
  product_ids: [],
  limit: MOST,
};

/** What can be bought, those with a photo first. */
function onRail(props: Props, ctx: SectionRenderContext): Piece[] {
  const picked = pickedProducts(props.product_ids ?? [], ctx);
  const pieces = (picked.length > 0 ? picked : ctx.products).filter((p) => !p.is_archived && !p.box_slots).map(asPiece);
  const here = pieces.filter((p) => !p.soldOut);
  const pool = here.length > 0 ? here : pieces;
  return [...pool.filter((p) => p.image), ...pool.filter((p) => !p.image)].slice(0, picked.length > 0 ? MOST : props.limit);
}

function ClothesRail({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = onRail(props, ctx);
  if (pieces.length === 0) return null;
  const locale = ctx.runtime.locale;
  // Three pieces hang with the first of them in the middle; more go round.
  const [first, second, third] = pieces;
  const three = pieces.length === 3;
  return (
    <>
      <RailStyle />
      <ClothesRailClient
        pieces={three ? [third, first, second] : pieces}
        start={three ? 1 : 0}
        title={resolveI18n(props.headline_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale) || resolveI18n(defaultProps.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "clothes_rail",
  category: "hero",
  name: { en: "Clothes rail", ar: "تعليقة الملابس" },
  description: {
    en: "Your pieces on a brass rail the shopper slides: they swing past, and the one she stops at turns to face her with its price and button.",
    ar: "قطعك معلّقة على تعليقة نحاس تسحبها الزبونة: تتمايل القطع، واللي توقف عليها تلتفت عليها ويطلع سعرها وزرها.",
  },
  thumbnail: "/sections/clothes_rail.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: ClothesRail,
};

registerSection(definition);
export default definition;
