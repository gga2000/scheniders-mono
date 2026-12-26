// =====================================================================
// Section — dress_spin
// =====================================================================
// A dress shop's opening: a dress hanging in a red room in hard sun, with
// nobody in it, and one word on the wall behind it. Swipe it and it turns,
// its skirt opens like a real one (a filmed twirl), and it comes round in
// the shop's next colour. The word opens with the skirt: the line between
// its letters is pulled wide, the way Arabic is written.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { DressSpinClient } from "./dress_spin.lazy";
import { finished, hexOrEmpty } from "../finished";

const schema = z.object({
  /** On the wall behind the dress. One word is best. */
  heading_i18n: i18nStringSchema,
  /** The dress comes round in the next one with every turn. */
  colours: z.array(z.object({ label_i18n: i18nStringSchema, hex: hexOrEmpty })).min(1).max(5),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "فرّيه", en: "Spin me", ku: "بیسوڕێنە" },
  colours: [
    { label_i18n: { ar: "أحمر", en: "Red", ku: "سوور" }, hex: "#d20e1a" },
    { label_i18n: { ar: "عاجي", en: "Ivory", ku: "عاجی" }, hex: "#f1e2cf" },
    { label_i18n: { ar: "أسود", en: "Black", ku: "ڕەش" }, hex: "#2a2422" },
  ],
  cta_label_i18n: { ar: "شوفي النفانيف", en: "See the dresses", ku: "کراسەکان ببینە" },
  cta_href: "/products",
};

function DressSpinRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  return (
    <DressSpinClient
      word={resolveI18n(props.heading_i18n, locale)}
      colours={finished(props.colours, (c) => c.hex !== "", defaultProps.colours).map((c) => ({ label: resolveI18n(c.label_i18n, locale), hex: c.hex }))}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "dress_spin",
  category: "hero",
  name: { en: "Spin the dress", ar: "فرّي النفنوف" },
  description: {
    en: "A dress in a red room. The shopper swipes it, it really turns and its skirt opens, and it comes round in another colour.",
    ar: "نفنوف بغرفة حمرة. الزبونة تسحبه ويفتر صدك وتنفتح تنورته، ويرجع بلون ثاني.",
  },
  thumbnail: "/sections/dress_spin.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: DressSpinRender,
};

registerSection(definition);
export default definition;
