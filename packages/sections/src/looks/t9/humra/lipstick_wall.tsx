// =====================================================================
// Section — lipstick_wall
// =====================================================================
// A makeup shop's opening: a plaster wall and a lipstick as large as a
// hand. It writes the shop's word by itself, then it is the shopper's: every
// drag leaves a real stroke. A tap on another shade changes the lipstick,
// the word and the whole wall.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { LipstickWallClient } from "./lipstick_wall.lazy";
import { shadeOf } from "./shades";

const schema = z.object({
  /** What the lipstick writes. One short word is best. */
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** The first one is on the wall when the page opens. */
  shades: z.array(z.object({ label_i18n: i18nStringSchema, color: z.string() })).min(1).max(6),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "حمرة", en: "Rouge", ku: "سووراو" },
  body_i18n: { ar: "اسحبي الحمرة وارسمي", en: "Drag the lipstick and draw", ku: "سووراوەکە ڕابکێشە و بکێشە" },
  shades: [
    { label_i18n: { ar: "أحمر صافي", en: "True red", ku: "سووری پاک" }, color: "#c8102a" },
    { label_i18n: { ar: "توتي", en: "Berry", ku: "توو" }, color: "#9c1040" },
    { label_i18n: { ar: "طابوگي", en: "Brick", ku: "خشتی" }, color: "#a23a24" },
    { label_i18n: { ar: "وردي ترابي", en: "Dusty rose", ku: "پەمەیی خۆڵەمێشی" }, color: "#b0555a" },
    { label_i18n: { ar: "نبيذي", en: "Plum", ku: "شەرابی" }, color: "#64142f" },
  ],
  cta_label_i18n: { ar: "شوفي المكياج", en: "See the makeup", ku: "مکیاجەکان ببینە" },
  cta_href: "/products",
};

function LipstickWallRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  return (
    <LipstickWallClient
      word={resolveI18n(props.heading_i18n, locale)}
      line={resolveI18n(props.body_i18n, locale)}
      shades={props.shades.map((s) => shadeOf(resolveI18n(s.label_i18n, locale), s.color))}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "lipstick_wall",
  category: "hero",
  name: { en: "Lipstick that writes", ar: "حمرة تكتب" },
  description: {
    en: "A big lipstick writes your word on the wall, then the shopper draws with it. Each shade colours the whole wall.",
    ar: "حمرة چبيرة تكتب كلمتك على الحايط، وبعدها الزبونة ترسم بيها. كل درجة تلوّن الحايط كله.",
  },
  thumbnail: "/sections/lipstick_wall.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: LipstickWallRender,
};

registerSection(definition);
export default definition;
