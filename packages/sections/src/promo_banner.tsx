// =====================================================================
// Section — promo_banner
// =====================================================================
// Full-width promo announcement. Headline + optional body + optional CTA
// + optional live countdown to an ISO target. Built as a client
// component because the countdown ticks in the browser.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { PromoBanner } from "./promo_banner.lazy";
import { withClientContext } from "./helpers/client-context";

const bannerBg = z.enum([
  "white",
  "mint",
  "butter",
  "lilac",
  "sky",
  "pink",
  "cream",
]);

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string().optional(),
  countdown_to_iso: z.string().optional(),
  bg: bannerBg,
});

export type Props = z.infer<typeof schema>;

// A percentage or a season here would be an offer the merchant never made.
const defaultProps: Props = {
  heading_i18n: { en: "Offers", ar: "العروض" },
  body_i18n: {
    en: "Every product with a lowered price, in one place.",
    ar: "كل المنتجات اللي نزل سعرها بمكان واحد.",
  },
  cta_label_i18n: { en: "See the offers", ar: "شوف العروض" },
  cta_href: "/products?sort=sale",
  countdown_to_iso: undefined,
  bg: "pink",
};

const definition: SectionDefinition<Props> = {
  type: "promo_banner",
  category: "conversion",
  name: { en: "Promo banner", ar: "لافتة عرض" },
  description: {
    en: "Full-width promo announcement with optional CTA and live countdown.",
    ar: "لافتة عرض كبيرة مع زر اختياري وعدّاد تنازلي مباشر.",
  },
  thumbnail: "/sections/promo_banner.svg",
  valid_on: ["home", "category", "product"],
  schema,
  defaultProps,
  render: withClientContext(PromoBanner),
};

registerSection(definition);
export default definition;
