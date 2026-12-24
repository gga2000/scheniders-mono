// =====================================================================
// Section — countdown_card
// =====================================================================
// Standalone countdown timer card. No promo copy — just the heading and
// the big ticking digits. After the target ISO passes, swaps in an
// "expired" label (optional). Client component because the timer ticks
// every second in the browser.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { CountdownCard } from "./countdown_card.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  target_iso: z.string().describe("datetime"),
  expired_label_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Drop closes in", ar: "العرض يخلص بعد" },
  // No date until the merchant sets one: a made-up "48 hours from now" was a
  // deadline nobody set, and it moved on every deploy.
  target_iso: "",
  expired_label_i18n: { en: "This drop has closed.", ar: "خلص هذا العرض." },
};

const definition: SectionDefinition<Props> = {
  type: "countdown_card",
  category: "conversion",
  name: { en: "Countdown card", ar: "بطاقة عدّاد تنازلي" },
  description: {
    en: "Standalone live countdown timer with optional expired label.",
    ar: "عدّاد تنازلي وحده بالصفحة، ويا نص اختياري يطلع لما يخلص.",
  },
  thumbnail: "/sections/countdown_card.svg",
  valid_on: ["home", "product", "cart"],
  schema,
  defaultProps,
  render: withClientContext(CountdownCard),
};

registerSection(definition);
export default definition;
