// =====================================================================
// Section — jewel_tray (the Lapis opening)
// =====================================================================
// The shop's pieces lie on velvet in hard sun and a real gold magnifying
// glass lies on the first of them. The shopper moves the glass (or taps a
// piece): whatever is under it is seen up close, and the name, the price and
// the button follow the piece.
//
// The pieces are the ones the merchant picked, else the shop's first ones in
// stock. Each is a plain link drawn on the server, so the scene also works
// before the page's code has loaded. A photo with a background lies there as
// a round gold locket, a piece without a photo as a gold plate with its name.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { asPiece, type Piece } from "../piece";
import { JewelTrayClient } from "./jewel_tray.lazy";
import { mixed } from "./mixed";
import { LapisStyle } from "./skin";

/** A phone has room for four of them. */
const MOST = 5;

const schema = z.object({
  title_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces on the velvet, the one under the glass first; empty = the shop's first ones. */
  manual_product_ids: z.array(z.string()),
  max_pieces: z.number().int().min(1).max(MOST).catch(MOST),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  title_i18n: { ar: "شوفها عن قرب", en: "Look closer", ku: "لە نزیکەوە بیبینە" },
  cta_label_i18n: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  manual_product_ids: [],
  max_pieces: MOST,
};

/** The pieces that can be bought, those with a photo first. */
function onVelvet(props: Props, ctx: SectionRenderContext): Piece[] {
  const picked = pickedProducts(props.manual_product_ids, ctx);
  const pieces = (picked.length > 0 ? picked : mixed(ctx.products, ctx)).filter((p) => !p.is_archived && !p.box_slots).map(asPiece);
  const here = pieces.filter((p) => !p.soldOut);
  const pool = here.length > 0 ? here : pieces;
  return [...pool.filter((p) => p.image), ...pool.filter((p) => !p.image)].slice(0, props.max_pieces);
}

function JewelTray({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = onVelvet(props, ctx);
  if (pieces.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <LapisStyle />
      <JewelTrayClient
        pieces={pieces}
        title={resolveI18n(props.title_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale) || resolveI18n(defaultProps.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "jewel_tray",
  category: "hero",
  name: { en: "Magnifying glass", ar: "العدسة المكبّرة" },
  description: {
    en: "Your pieces on velvet under a gold magnifying glass the shopper moves to see each one up close.",
    ar: "قطعك على مخمل وفوقها عدسة ذهبية يحرّكها الزبون حتى يشوف كل قطعة عن قرب.",
  },
  thumbnail: "/sections/jewel_tray.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("manual_product_ids"),
  render: JewelTray,
};

registerSection(definition);
export default definition;
