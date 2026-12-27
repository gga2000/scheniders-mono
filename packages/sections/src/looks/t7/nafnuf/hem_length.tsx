// =====================================================================
// Section — hem_length
// =====================================================================
// «وين يوصل؟», the question under every dress. A dress stands over a pair
// of shoes; the shopper sets her height and pulls the hem, and reads how
// long that is in centimetres and where it ends on her. The button asks the
// shop on WhatsApp for exactly that, with her height typed in.
//
// On a product's page it shows for what has a hem, and starts at the length
// that the product's own words give.
//
// The dress is a photo in two parts: the skirt is shown down to the cut,
// and its real hem is brought up to it, drawn in to the skirt's own width.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { HemLengthClient } from "./hem_length.lazy";
import { SHORTEST, TALLEST, hangs, lengthIn } from "./reach";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  height_label_i18n: i18nStringSchema,
  /** The height it starts on, and the length the dress starts at. */
  height_cm: z.number().int().min(SHORTEST).max(TALLEST),
  length_cm: z.number().int().min(70).max(160),
  /** The way to ask for that length on WhatsApp. */
  button_label_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "وين يوصل؟", en: "How long is it on me?", ku: "تا کوێ دەگات؟" },
  height_label_i18n: { ar: "طولچ", en: "Your height", ku: "باڵات" },
  height_cm: 160,
  length_cm: 126,
  button_label_i18n: { ar: "اسألينا", en: "Ask us", ku: "بپرسە" },
};

function HemLengthRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  if (ctx.product && !hangs(ctx.product)) return null;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const label = resolveI18n(props.button_label_i18n, locale);
  return (
    <HemLengthClient
      heading={resolveI18n(props.heading_i18n, locale)}
      heightLabel={resolveI18n(props.height_label_i18n, locale)}
      height={props.height_cm}
      length={(ctx.product && lengthIn(ctx.product)) ?? props.length_cm}
      ask={digits && label ? { label, number: digits } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "hem_length",
  category: "content",
  name: { en: "How long is it on me?", ar: "وين يوصل؟" },
  description: {
    en: "The shopper sets her height and pulls the dress's hem. She reads the length in centimetres and where it ends on her: the knee, mid calf, the ankle or the floor.",
    ar: "الزبونة تختار طولها وتسحب ذيل النفنوف، وتعرف الطول بالسنتيمتر ووين يوصل عليها: الركبة، نص الساق، الكاحل أو الگاع.",
  },
  thumbnail: "/sections/hem_length.svg",
  valid_on: ["home", "product", "category"],
  schema,
  defaultProps,
  render: HemLengthRender,
};

registerSection(definition);
export default definition;
