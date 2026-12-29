// =====================================================================
// Section — setup_builder
// =====================================================================
// The shopper builds a whole setup: a wall of parts (screen, keyboard, mouse…),
// each showing one product, the first of them large. Its name opens it, a tap
// on the photo swaps it for the next one from the same section, a switch
// leaves it out, and the running total adds everything at once. Only products
// that can go straight in the cart are offered; the total is the plain sum of
// their prices. A shop that never sorted its goods into kinds still gets one of
// each (kinds.ts). The shelf further down goes on with the rest (`shows`).
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { doorSchema } from "../doors";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";
import { LEAST, resolveParts } from "./setup";
import { SetupBuilderClient } from "./setup_builder.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  subheading_i18n: i18nStringOptional,
  /** The parts, each a category to pick from; empty = the shop's own categories, then its products. */
  items: z.array(doorSchema.omit({ image_url: true }).extend({ href: z.string().describe("category").optional() })).max(8),
  cta_label_i18n: i18nStringOptional,
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ركّب مكتبك", en: "Build your desk", ku: "مێزەکەت ڕێکبخە" },
  subheading_i18n: { ar: "شيل اللي عندك، وخلّي اللي ناقصك", en: "Leave out what you have, keep what's missing", ku: "ئەوەی هەتە لایبە، ئەوەی پێویستتە بیهێڵەوە" },
  items: [],
  cta_label_i18n: { ar: "ضيفهم كلهم", en: "Add them all", ku: "هەموویان زیاد بکە" },
};

function SetupBuilder({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const parts = resolveParts(props, ctx);
  if (parts.length < LEAST) return null;
  return (
    <>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      <SetupBuilderClient
        parts={parts}
        heading={resolveI18n(props.heading_i18n, locale)}
        sub={resolveI18n(props.subheading_i18n, locale)}
        cta={resolveI18n(props.cta_label_i18n, locale)}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "setup_builder",
  anchor: "setup",
  category: "conversion",
  name: { en: "Build a setup", ar: "ركّب المجموعة" },
  description: {
    en: "A wall of parts the shopper swaps or leaves out, with one total and one button.",
    ar: "قطع يبدّلها الزبون أو يشيلها، ويا مجموع واحد وزر واحد.",
  },
  showsWhen: { en: "Needs 2 parts, each a category with products sold without a choice of colour or size.", ar: "يحتاج قطعتين، وكل قطعة تصنيف بيه منتجات تنباع بدون اختيار لون أو قياس.", at: "categories" },
  thumbnail: "/sections/setup_builder.svg",
  // A category page holds that category's products alone: one part, no setup.
  valid_on: ["home"],
  schema,
  defaultProps,
  shows: (props, ctx) => {
    const parts = resolveParts(props, ctx);
    return parts.length < LEAST ? [] : parts.map((part) => part.options[0].id);
  },
  render: SetupBuilder,
  needsFullCatalogue: true,
};

registerSection(definition);
export default definition;
