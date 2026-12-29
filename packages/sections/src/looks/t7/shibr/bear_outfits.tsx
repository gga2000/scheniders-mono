// =====================================================================
// Section — bear_outfits
// =====================================================================
// A children's clothes shop's opening: a teddy bear in the sun and one word
// on the wall, «دغدغه». Tickle him and he laughs, the word laughs with him,
// longer the longer it lasts, and he leaps and lands in his next clothes.
// The button under him says what they are for and goes to them.
//
// Which clothes he has, what each is for and where it leads are the
// merchant's: a shop with no raincoats takes the raincoat away.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { OUTFITS } from "./bear";
import { BearOutfitsClient } from "./bear_outfits.lazy";

const schema = z.object({
  /** Painted on the wall. One word is best. */
  heading_i18n: i18nStringSchema,
  outfits: z
    .array(z.object({ outfit: z.enum(OUTFITS), label_i18n: i18nStringSchema, href: z.string() }))
    .min(1)
    .max(OUTFITS.length),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "دغدغه", en: "Tickle him", ku: "ختوکەی بدە" },
  outfits: [
    { outfit: "play", label_i18n: { ar: "للروضة", en: "For nursery", ku: "بۆ باخچەی منداڵان" }, href: "/products" },
    { outfit: "rain", label_i18n: { ar: "للمطر", en: "For the rain", ku: "بۆ باران" }, href: "/products" },
    { outfit: "eid", label_i18n: { ar: "للعيد", en: "For Eid", ku: "بۆ جەژن" }, href: "/products" },
    { outfit: "party", label_i18n: { ar: "للحفلة", en: "For the party", ku: "بۆ ئاهەنگ" }, href: "/products" },
    { outfit: "sleep", label_i18n: { ar: "للنوم", en: "For bed", ku: "بۆ خەوتن" }, href: "/products" },
  ],
};

function BearOutfitsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <BearOutfitsClient
      word={resolveI18n(props.heading_i18n, locale)}
      clothes={props.outfits.map((o) => ({ outfit: o.outfit, label: resolveI18n(o.label_i18n, locale), href: o.href }))}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "bear_outfits",
  category: "hero",
  name: { en: "Tickle the bear", ar: "دغدغ الدب" },
  description: {
    en: "A teddy bear in the sun. The shopper tickles him, he laughs, leaps and lands in other clothes, and the button leads to them. You choose his clothes and what each is for.",
    ar: "دب بالشمس. الزبون يدغدغه، يضحك ويطفر وينزل بلبسة ثانية، والزر يوديه عليها. إنت تختار لبساته وكل وحدة لشنو.",
  },
  thumbnail: "/sections/bear_outfits.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: BearOutfitsRender,
};

registerSection(definition);
export default definition;
