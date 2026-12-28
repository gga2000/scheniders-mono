// =====================================================================
// Section — quiet_street
// =====================================================================
// A loud red street, everybody rushing, and one person in the middle of it
// with headphones on. The shopper presses the switch: silence opens round
// the headphones, the cars and the people are gone, the jagged line of noise
// lies flat. In the silence stand the shop's products that shut noise out.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import { slim } from "../../t3/shared";
import { findNamed } from "../find";
import { noiseCancelling } from "./loudness";
import { QuietStreetClient } from "./quiet_street.lazy";

const schema = z.object({
  loud_heading_i18n: i18nStringSchema,
  quiet_heading_i18n: i18nStringSchema,
  /** The words on the switch. */
  switch_label_i18n: i18nStringSchema,
  product_ids: z.array(z.string()).max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  loud_heading_i18n: { ar: "الشارع عالي؟", en: "Loud out there?", ku: "شەقام دەنگی بەرزە؟" },
  quiet_heading_i18n: { ar: "سكّته.", en: "Hush.", ku: "بێدەنگی بکە." },
  switch_label_i18n: { ar: "عزل الضوضاء", en: "Noise cancelling", ku: "لابردنی ژاوەژاو" },
  product_ids: [],
};

/** As many as stand in the silence. */
const MOST = 3;

function QuietStreetRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <QuietStreetClient
      loud={resolveI18n(props.loud_heading_i18n, locale)}
      hush={resolveI18n(props.quiet_heading_i18n, locale)}
      label={resolveI18n(props.switch_label_i18n, locale)}
      products={findNamed(ctx, props.product_ids, noiseCancelling).slice(0, MOST).map(slim)}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "quiet_street",
  category: "products",
  name: { en: "Silence the street", ar: "سكّت الشارع" },
  description: {
    en: "A loud street goes silent round somebody wearing headphones when the shopper turns the switch. Your noise cancelling products stand in the silence.",
    ar: "شارع عالي يسكت حول واحد لابس سماعات من الزبون يشغّل العزل. وبالسكوت تطلع منتجاتك اللي تعزل الصوت.",
  },
  thumbnail: "/sections/quiet_street.svg",
  valid_on: ["home", "category", "about"],
  // It looks through the whole shop, not the home page's first few.
  needsFullCatalogue: true,
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: QuietStreetRender,
};

registerSection(definition);
export default definition;
