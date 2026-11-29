// =====================================================================
// Section — usage_steps
// =====================================================================
// «شلون تستخدمينه»: numbered steps for one product, with a الصبح /
// بالليل toggle when the merchant wrote both. The steps are the product's
// own: two text attributes (by default `how_to_am` and `how_to_pm`), one
// step per line. A product with neither renders nothing, so the template
// never shows a routine the merchant did not write.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { UsageStepsClient } from "./usage_steps.client";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Text attribute with the morning steps, one per line. */
  morning_key: z.string(),
  /** Text attribute with the night steps, one per line. */
  night_key: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون تستخدمينه", en: "How to use it", ku: "چۆن بەکاری دەهێنیت" },
  morning_key: "how_to_am",
  night_key: "how_to_pm",
};

/** One step per non-empty line, without the numbers a merchant may type. */
export function stepsFrom(product: Product | undefined, key: string, locale: SectionRenderContext["runtime"]["locale"]): string[] {
  const a = product?.attributes?.find((x) => x.def.key === key);
  if (!a || a.kind !== "text") return [];
  return resolveI18n(a.value, locale)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[0-9٠-٩]+[.)\-–]|[-•*])\s*/, "").trim())
    .filter(Boolean);
}

function UsageStepsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const morning = stepsFrom(ctx.product, props.morning_key, locale);
  const night = stepsFrom(ctx.product, props.night_key, locale);
  if (morning.length === 0 && night.length === 0) return null;
  return (
    <UsageStepsClient
      heading={resolveI18n(props.heading_i18n, locale)}
      morning={morning}
      night={night}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "usage_steps",
  category: "content",
  name: { en: "How to use", ar: "طريقة الاستخدام" },
  description: {
    en: "Numbered steps from the product's own how-to, with a morning / night switch when both are written.",
    ar: "خطوات مرقّمة من طريقة استخدام المنتج نفسه، ويا زر الصبح / بالليل إذا انكتبت الثنتين.",
  },
  thumbnail: "/sections/usage_steps.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  needsProductAttributes: true,
  render: UsageStepsRender,
};

registerSection(definition);
export default definition;
