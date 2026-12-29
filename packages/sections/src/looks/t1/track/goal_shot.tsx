// =====================================================================
// Section — goal_shot (the sport shop's opening)
// =====================================================================
// A football goal before a sunlit wall, and the shop's pieces tied into its
// net. The shopper shoots the ball at the one they like: the net gives way,
// the piece swings, and its name, price and button stand below. The ball
// drops, bounces and rolls back for the next shot.
//
// The pieces are the ones the merchant picked, else the newest in stock. The
// server draws the goal, the net and the pieces, each a plain link, so the
// scene also works before the page's code has loaded. A shop's own photo hangs
// there as a board tied by its corners, a piece without a photo as a board with
// its name.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { asPiece, type Piece } from "../piece";
import { GoalShotClient } from "./goal_shot.lazy";
import { TrackStyle } from "./skin";
import { MOST } from "./spots";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  /** What stands on the wall when a shot is in. */
  goal_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces in the net, the chosen one first; empty = the newest in stock. */
  product_ids: z.array(z.string()).max(MOST).optional(),
  /** How many pieces hang when the shop picked none itself. */
  limit: z.number().int().min(1).max(MOST).catch(MOST),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "شوت وشوف", en: "Take a shot", ku: "شووتێک لێدە" },
  goal_i18n: { ar: "گول!", en: "Goal!", ku: "گۆڵ!" },
  cta_label_i18n: { ar: "ضيفها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
  product_ids: [],
  limit: MOST,
};

/** What can be bought, those with a photo first. */
function inTheNet(props: Props, ctx: SectionRenderContext): Piece[] {
  const picked = pickedProducts(props.product_ids ?? [], ctx);
  const pieces = (picked.length > 0 ? picked : ctx.products).filter((p) => !p.is_archived && !p.box_slots).map(asPiece);
  const here = pieces.filter((p) => !p.soldOut);
  const pool = here.length > 0 ? here : pieces;
  return [...pool.filter((p) => p.image), ...pool.filter((p) => !p.image)].slice(0, picked.length > 0 ? MOST : props.limit);
}

function GoalShot({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const pieces = inTheNet(props, ctx);
  if (pieces.length === 0) return null;
  const locale = ctx.runtime.locale;
  const say = (key: "goal_i18n" | "cta_label_i18n") => resolveI18n(props[key], locale) || resolveI18n(defaultProps[key], locale);
  return (
    <>
      <TrackStyle />
      <GoalShotClient pieces={pieces} title={resolveI18n(props.headline_i18n, locale)} goal={say("goal_i18n")} cta={say("cta_label_i18n")} locale={locale} />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "goal_shot",
  category: "hero",
  name: { en: "Shoot at the goal", ar: "شوت عالگول" },
  description: {
    en: "Your pieces hang in a football goal: the shopper flicks the ball at the one they like, the net shakes, and its price and button appear.",
    ar: "قطعك معلّقة بشبكة گول: الزبون يشوت الطوبة على اللي تعجبه، تهتز الشبكة ويطلع سعرها وزرها.",
  },
  thumbnail: "/sections/goal_shot.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: GoalShot,
};

registerSection(definition);
export default definition;
