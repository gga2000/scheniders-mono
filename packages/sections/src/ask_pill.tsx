// =====================================================================
// Section — ask_pill («محتار؟ احچي ويانه»)
// =====================================================================
// A glass pill that rises at the foot of the screen once the shopper has
// scrolled past the first screen, and opens the store's WhatsApp with a
// question already typed. For big purchases, where people ask before they
// order (Showroom). Renders nothing when the store has no WhatsApp number.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { readsRtl } from "./helpers/reading";
import { showroomString } from "./helpers/showroom-strings";
import { resolveTenantWhatsapp, whatsappLink } from "./helpers/whatsapp";
import { AskPillClient } from "./ask_pill.lazy";

const schema = z.object({
  label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  label_i18n: { ar: "محتار؟ احجي ويانا", en: "Not sure? Talk to us", ku: "دڵنیا نیت؟ قسەمان لەگەڵ بکە" },
};

function AskPillRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const href = whatsappLink(resolveTenantWhatsapp(ctx.tenant), showroomString("ask_store", locale));
  const label = resolveI18n(props.label_i18n, locale);
  if (!href || !label) return null;
  return <AskPillClient href={href} label={label} rtl={readsRtl(locale)} />;
}

const definition: SectionDefinition<Props> = {
  type: "ask_pill",
  overlay: true,
  category: "conversion",
  name: { en: "Ask us pill", ar: "زر اسألنا" },
  description: {
    en: "A floating WhatsApp pill that appears after the first screen. Shows only when the store has a WhatsApp number.",
    ar: "زر واتساب عايم يطلع بعد أول شاشة. يطلع بس إذا المتجر عنده رقم واتساب.",
  },
  thumbnail: "/sections/ask_pill.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: AskPillRender,
};

registerSection(definition);
export default definition;
