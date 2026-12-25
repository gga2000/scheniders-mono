// =====================================================================
// Section — phone_match
// =====================================================================
// «شنو موبايلك؟»: a hand holds a phone, and the apps on it are the phones
// people own. The shopper taps theirs, it opens like an app, and inside are
// the covers that fit it. The phones come from the options the covers are
// really sold in, and the merchant can name more. A phone with nothing for
// it says so and leads to a question on WhatsApp.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { chooseProducts, slim } from "../../t3/shared";
import { modelName, phonesOf } from "./models";
import type { PhoneApp } from "./phone_match.client";
import { PhoneMatchClient } from "./phone_match.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** Phones to show besides the ones found on the products. */
  phone_models: z.array(z.string().trim().min(1).max(40)).max(12),
  /** The last app: «موبايلي مو هنا». */
  other_label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو موبايلك؟", en: "Which phone is yours?", ku: "مۆبایلەکەت چییە؟" },
  body_i18n: { ar: "اضغط عليه وشوف شنو يركب عليه.", en: "Tap it and see what fits.", ku: "دەستی لێ بدە و ببینە چی لێی دێت." },
  phone_models: ["iPhone 17 Pro Max", "iPhone 16 Pro", "iPhone 15", "iPhone 13", "Galaxy S25 Ultra", "Galaxy A56", "Redmi Note 14"],
  other_label_i18n: { ar: "موبايلي مو هنا", en: "Mine is not here", ku: "ی من لێرە نییە" },
};

/** Four rows of three: one screen of apps. */
const MOST = 12;

export function resolveApps(props: Props, ctx: SectionRenderContext): PhoneApp[] {
  const buyable = chooseProducts([], ctx, ctx.products.length);
  return phonesOf(buyable, props.phone_models, MOST).map(({ model, products }) => ({ ...model, name: modelName(model), products: products.slice(0, 8).map(slim) }));
}

function PhoneMatchRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const number = resolveTenantWhatsapp(ctx.tenant);
  return (
    <PhoneMatchClient
      heading={resolveI18n(props.heading_i18n, locale)}
      body={resolveI18n(props.body_i18n, locale)}
      apps={resolveApps(props, ctx)}
      other={resolveI18n(props.other_label_i18n, locale)}
      whatsapp={number ? whatsappDigits(number) : ""}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "phone_match",
  category: "products",
  name: { en: "Which phone is yours", ar: "شنو موبايلك" },
  description: {
    en: "A hand holds a phone, and its apps are the phones your covers fit. The shopper taps theirs and sees what fits it.",
    ar: "إيد شايلة موبايل، وتطبيقاته هي الموبايلات اللي تبيع إلها. الزبون يضغط على موبايله ويشوف شنو يركب عليه.",
  },
  thumbnail: "/sections/phone_match.svg",
  valid_on: ["home", "category", "about"],
  schema,
  defaultProps,
  render: PhoneMatchRender,
};

registerSection(definition);
export default definition;
