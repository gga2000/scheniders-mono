// =====================================================================
// Section — jacket_zip
// =====================================================================
// A men's clothes shop's opening: the whole window is a black leather
// jacket, zipped up, with one word printed across it. Pull the zip and the
// jacket falls open on its blue lining, and the shop is inside: a line and
// the way to its products.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { JacketZipClient } from "./jacket_zip.lazy";

const schema = z.object({
  /** Printed on the leather, across the zip. One word is best. */
  heading_i18n: i18nStringSchema,
  /** Inside the jacket. */
  inside_i18n: i18nStringSchema,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "افتح", en: "Open", ku: "بیکەرەوە" },
  inside_i18n: { ar: "كشختك جوّه", en: "Your look is inside", ku: "جوانیت لە ناوەوەیە" },
  cta_label_i18n: { ar: "شوف القماصل", en: "See the jackets", ku: "چاکەتەکان ببینە" },
  cta_href: "/products",
};

function JacketZipRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const label = resolveI18n(props.cta_label_i18n, locale);
  return (
    <JacketZipClient
      word={resolveI18n(props.heading_i18n, locale)}
      inside={resolveI18n(props.inside_i18n, locale)}
      shop={label && props.cta_href ? { label, href: props.cta_href } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "jacket_zip",
  category: "hero",
  name: { en: "Unzip the jacket", ar: "افتح القمصلة" },
  description: {
    en: "A leather jacket fills the screen. The shopper pulls its zip, it falls open on a blue lining, and the shop's line and button are inside.",
    ar: "قمصلة جلد تترس الشاشة. الزبون يسحب السحّاب وتنفتح على بطانة زرگة، وجوّاها كلمتك والزر.",
  },
  thumbnail: "/sections/jacket_zip.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: JacketZipRender,
};

registerSection(definition);
export default definition;
