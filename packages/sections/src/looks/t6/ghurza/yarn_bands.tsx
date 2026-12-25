// =====================================================================
// Section — yarn_bands
// =====================================================================
// «اختار ألوانك»: a cloth hangs from a wooden needle and five balls of
// yarn lie under it. A tap on a ball knits the next band in its colour,
// row by row, and the cloth moves down to make room. The shopper sends the
// four colours to the shop on WhatsApp.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { YarnBandsClient } from "./yarn_bands.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringOptional,
  /** `{colours}` becomes the four colours on the cloth. */
  whatsapp_message_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "اختار ألوانك", en: "Pick your colours", ku: "ڕەنگەکانت هەڵبژێرە" },
  body_i18n: { ar: "دوس على الخيط ونحبكه.", en: "Tap a yarn and we knit it.", ku: "دەست لە داوەکە بدە." },
  button_label_i18n: { ar: "اسألنا عن هالألوان", en: "Ask us about these colours", ku: "دەربارەی ئەم ڕەنگانە بپرسە" },
  whatsapp_message_i18n: {
    ar: "مرحبا، أريد أسأل عن قطعة بهالألوان: {colours}",
    en: "Hi, I want to ask about a piece in these colours: {colours}",
    ku: "سڵاو، دەربارەی پارچەیەک بەم ڕەنگانە: {colours}",
  },
};

function YarnBandsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const label = resolveI18n(props.button_label_i18n, locale);
  return (
    <YarnBandsClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      ask={digits && label ? { digits, label, message: resolveI18n(props.whatsapp_message_i18n, locale) } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "yarn_bands",
  category: "content",
  name: { en: "Pick your colours", ar: "اختار ألوانك" },
  description: {
    en: "A knitted cloth and five balls of yarn. Each tap knits a band in that colour; the shopper sends you the colours on WhatsApp.",
    ar: "قماش محبوك وخمس كبب خيط. كل دوسة تحبك سطر بلونها، والزبون يدزلك الألوان بالواتساب.",
  },
  thumbnail: "/sections/yarn_bands.svg",
  valid_on: ["home", "product", "category", "about"],
  schema,
  defaultProps,
  render: YarnBandsRender,
};

registerSection(definition);
export default definition;
