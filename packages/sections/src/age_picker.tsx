// =====================================================================
// Section — age_picker
// =====================================================================
// «شكد عمره؟»: one playful slider for the child's age, with a cutout that
// grows as the age goes up. The age is kept for the visit; the age grid
// hides what does not fit it and the product page suggests a size from
// it. Renders nothing until at least one product carries an age range, so
// a store never shows a slider that filters nothing.
// =====================================================================

import { z } from "zod";
import { KIDS_AGE_LIMIT, ageRangeOf, resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, urlString } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { AgePickerClient } from "./age_picker.lazy";
import { kidsString } from "./helpers/kids-strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** The oldest age on the slider. */
  max_age: z.number().int().min(3).max(KIDS_AGE_LIMIT),
  /** A cutout that grows with the age; empty shows none. */
  mascot_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شكد عمره؟", en: "How old is the child?", ku: "تەمەنی چەندە؟" },
  max_age: 12,
  mascot_url: "/templates/kids/buddy.webp",
};

/** True when some product on the page says which ages it suits. */
export function hasAgedProducts(ctx: Pick<SectionRenderContext, "products">): boolean {
  return ctx.products.some((p) => !p.is_archived && ageRangeOf(p) !== null);
}

function AgePickerRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  if (!hasAgedProducts(ctx)) return null;
  const locale = ctx.runtime.locale;
  return (
    <AgePickerClient
      heading={resolveI18n(props.heading_i18n, locale).trim() || kidsString("how_old", locale)}
      maxAge={props.max_age}
      mascot={props.mascot_url?.trim() || null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "age_picker",
  anchor: "age",
  category: "products",
  name: { en: "Age picker", ar: "اختيار العمر" },
  description: {
    en: "A slider for the child's age. The age grid then shows only what fits that age, and product pages suggest a size from it.",
    ar: "شريط لعمر الطفل. بعدها شبكة المنتجات تطلّع بس اللي يناسب هالعمر، وصفحة المنتج تقترح قياس حسبه.",
  },
  thumbnail: "/sections/age_picker.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: AgePickerRender,
};

registerSection(definition);
export default definition;
