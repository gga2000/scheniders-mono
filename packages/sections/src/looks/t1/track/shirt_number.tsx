// =====================================================================
// Section — shirt_number
// =====================================================================
// «قياسك رقمك». A player stands with his back to the shopper: the shop's name
// on his shoulders, and the shopper's size as his number. Pull the number
// sideways, or step on another box of the ladder under him, and the pieces that
// are in stock in that size stand below, each added in it with one tap. The
// size is remembered on the shopper's phone and marked on every product page.
//
// The sizes come from the shop's own stock (shirts.ts). A shop without sizes
// plays by department: the shirt carries the department's name.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { ShirtNumberClient } from "./shirt_number.lazy";
import { teamOf } from "./shirts";
import { TrackStyle } from "./skin";
import { pitchWord } from "./words";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** What stands over the number; empty = the shop's name. */
  shirt_name_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "قياسك رقمك", en: "Your size, your number", ku: "قەبارەت ژمارەتە" },
};

function ShirtNumber({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const team = teamOf(ctx.products, ctx.categories, ctx.category_product_ids);
  if (!team) return null;
  const locale = ctx.runtime.locale;
  // The title it comes with is only true of sizes. Until the merchant writes
  // one, a shop that plays by department gets one that holds.
  const written = resolveI18n(props.heading_i18n, locale).trim();
  const title = team.by === "department" && written === resolveI18n(defaultProps.heading_i18n, locale) ? pitchWord("pick_department", locale) : written;
  return (
    <>
      <TrackStyle />
      <ShirtNumberClient title={title} club={resolveI18n(props.shirt_name_i18n, locale).trim() || ctx.tenant.business_name} team={team} tenantId={ctx.tenant.id} locale={locale} />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "shirt_number",
  category: "products",
  name: { en: "Your size is your number", ar: "القياس رقم القميص" },
  description: {
    en: "A player wears your shop's name and the shopper's size as his number. They swipe to their size, see your pieces in stock in it and add one in a tap.",
    ar: "لاعب لابس اسم متجرك وقياس الزبون رقمه. يسحب الرقم لحد قياسه، يشوف قطعك الموجودة بيه ويضيفها بضغطة.",
  },
  thumbnail: "/sections/shirt_number.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  needsFullCatalogue: true,
  render: ShirtNumber,
};

registerSection(definition);
export default definition;
