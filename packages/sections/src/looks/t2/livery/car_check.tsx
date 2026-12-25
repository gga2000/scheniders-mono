// =====================================================================
// Section — car_check
// =====================================================================
// On a product page: the car the shopper wrote before, on its plate, and
// one tap to ask the shop whether this product fits it. Shown only when the
// shop has a WhatsApp number to answer from.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import { cn } from "../../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { flow } from "../kit";
import { CarPlate } from "./car.lazy";
import { Paint } from "../paint";
import { LIVERY_PARTS } from "./css";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  cars: z.array(z.string()).max(60),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يركب على سيارتك؟", en: "Does it fit your car?", ku: "بۆ ئۆتۆمبێلەکەت دەگونجێت؟" },
  cta_label_i18n: { ar: "اسألنا على واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ لێمان بپرسە" },
  cars: [],
};

function CarCheck({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const wa = resolveTenantWhatsapp(ctx.tenant);
  if (!ctx.product || !wa) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <section className="px-4 py-8">
      <Paint look="livery" css={LIVERY_PARTS} />
      <div className="mx-auto max-w-3xl">
        {heading && (
          <h2 data-i18n-field="heading_i18n" className={cn("mb-4 font-bk-display text-[clamp(30px,9vw,52px)] font-black leading-[1.15] text-bk-ink", flow(locale))}>
            {heading}
          </h2>
        )}
        <CarPlate
          cars={props.cars}
          locale={locale}
          whatsapp={`https://wa.me/${whatsappDigits(wa)}`}
          product={cardName(ctx.product)}
          cta={resolveI18n(props.cta_label_i18n, locale).trim() || resolveI18n(defaultProps.cta_label_i18n, locale)}
          search={false}
        />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "car_check",
  category: "content",
  name: { en: "Does it fit my car", ar: "يركب على سيارتي" },
  description: {
    en: "The shopper's car on a plate, and a WhatsApp question about this product. Needs a WhatsApp number.",
    ar: "سيارة الزبون على رقم، وسؤال على واتساب عن هذا المنتج. يحتاج رقم واتساب.",
  },
  showsWhen: { en: "Needs the store's WhatsApp number.", ar: "يحتاج رقم واتساب المتجر." },
  thumbnail: "/sections/car_check.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: CarCheck,
};

registerSection(definition);
export default definition;
