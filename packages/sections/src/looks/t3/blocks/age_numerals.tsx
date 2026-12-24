// =====================================================================
// Section — age_numerals
// =====================================================================
// "How old?" answered with giant number blocks. Pressing one sinks it and
// brings the toys whose own age range holds that age. The numbers come
// from the ages the merchant wrote on the products: an age no toy covers
// has no block, and a store that wrote none has no section.
// =====================================================================

import { z } from "zod";
import { ageRangeOf, fitsAge, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { slim } from "../shared";
import { AgeNumeralsClient } from "./age_numerals.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Ages in years, one block each. */
  ages: z.array(z.number().int().min(0).max(17)).min(1).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد عمره؟", en: "How old?", ku: "تەمەنی چەندە؟" },
  ages: [1, 3, 5, 8],
};

function AgeNumeralsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const live = ctx.products.filter((p) => !p.is_archived && p.image_url);
  const blocks = [...new Set(props.ages)]
    .map((age) => ({ age, products: live.filter((p) => fitsAge(ageRangeOf(p), age)).slice(0, 6).map(slim) }))
    .filter((b) => b.products.length > 0);
  if (blocks.length < 2) return null;
  return <AgeNumeralsClient heading={resolveI18n(props.heading_i18n, locale)} blocks={blocks} locale={locale} />;
}

const definition: SectionDefinition<Props> = {
  type: "age_numerals",
  category: "products",
  name: { en: "Age number blocks", ar: "أرقام العمر" },
  description: {
    en: "Giant number blocks for the child's age. Pressing one shows the products whose age range fits.",
    ar: "مكعبات أرقام كبيرة لعمر الطفل. ضغطة وحدة وتطلع المنتجات المناسبة لعمره.",
  },
  thumbnail: "/sections/age_numerals.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: AgeNumeralsRender,
};

registerSection(definition);
export default definition;
