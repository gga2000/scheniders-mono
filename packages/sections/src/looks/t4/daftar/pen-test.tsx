// =====================================================================
// Section — pen_test
// =====================================================================
// «جرّب القلم»: the scrap of paper stationers keep by the pens. The shopper
// picks a pen, a pencil or a marker and an ink, and really writes on the
// ruled page: a slow nib lays a wide line and a fast one a thin line.
// Nothing written is kept or sent.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { PenTestClient } from "./pen-test.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "جرّب القلم", en: "Try the pen", ku: "قەڵەمەکە تاقی بکەوە" },
  body_i18n: undefined,
  cta_label_i18n: { ar: "شوف الأقلام", en: "See the pens", ku: "قەڵەمەکان ببینە" },
  cta_href: "/products",
};

function PenTestRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <PenTestClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      ctaLabel={resolveI18n(props.cta_label_i18n, locale)}
      ctaHref={props.cta_href}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "pen_test",
  category: "story",
  name: { en: "Try the pen", ar: "جرّب القلم" },
  description: {
    en: "A ruled page the shopper can write on with a pen, a pencil or a marker in your shop's colours.",
    ar: "ورقة مسطّرة يكتب عليها الزبون بقلم حبر أو رصاص أو ماركر بألوان متجرك.",
  },
  thumbnail: "/sections/pen_test.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: PenTestRender,
};

registerSection(definition);
export default definition;
