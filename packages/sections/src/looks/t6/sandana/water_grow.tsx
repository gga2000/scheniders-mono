// =====================================================================
// Section — water_grow
// =====================================================================
// A plant shop's opening: a clay pot of bare soil on a pink ledge in hard
// sun, a green can beside it, and one word painted on the wall. A tap tips
// the can, water falls, and the plant grows for real (a time-lapse clip
// that plays from rest to rest). Three waterings and it flowers.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { WaterGrowClient } from "./water_grow.lazy";

const schema = z.object({
  /** Painted on the wall over the bare soil. One word is best. */
  heading_i18n: i18nStringSchema,
  /** On the wall while it grows. */
  growing_word_i18n: i18nStringSchema,
  /** On the wall when it flowers. */
  flower_word_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  water_label_i18n: i18nStringSchema,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اسقيها", en: "Water me", ku: "ئاوم بدە" },
  growing_word_i18n: { ar: "بعد", en: "More", ku: "زیاتر" },
  flower_word_i18n: { ar: "فتحت!", en: "Hello!", ku: "گوڵم کرد" },
  body_i18n: { ar: "زرع يوصلك لباب البيت", en: "Plants, brought to your door", ku: "ڕووەک بۆ بەردەرگا" },
  water_label_i18n: { ar: "صب ماي", en: "Pour water", ku: "ئاو بکە" },
  cta_label_i18n: { ar: "شوف الزرع", en: "See the plants", ku: "ڕووەکەکان ببینە" },
  cta_href: "/products",
};

function WaterGrowRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  return (
    <WaterGrowClient
      words={{ start: resolveI18n(props.heading_i18n, locale), again: resolveI18n(props.growing_word_i18n, locale), done: resolveI18n(props.flower_word_i18n, locale) }}
      line={resolveI18n(props.body_i18n, locale)}
      pourLabel={resolveI18n(props.water_label_i18n, locale)}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "water_grow",
  category: "hero",
  name: { en: "Water it and it grows", ar: "اسقيها وتكبر" },
  description: {
    en: "A pot of soil and a watering can. Each tap waters it and the plant really grows, until it flowers and opens the shop.",
    ar: "سندانة تراب ومرشّة ماي. كل دوسة تسقيها والنبتة تكبر گدام الزبون، ومن تفتح توديه للمنتجات.",
  },
  thumbnail: "/sections/water_grow.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: WaterGrowRender,
};

registerSection(definition);
export default definition;
