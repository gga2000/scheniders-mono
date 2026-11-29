// =====================================================================
// Section — delivery_when
// =====================================================================
// «متى تريده؟» — the store's open delivery choices as chips, at the top of
// a food menu, so the shopper picks today or tomorrow before filling the
// basket. The choice follows them into the cart and the order; the
// checkout server checks it against the schedule again.
//
// Real only: the choices come from the merchant's own delivery schedule
// (commerce.delivery_schedule) in Baghdad time. With no schedule, or with
// nothing open in the days it covers, the section renders nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { DeliveryWhenClient } from "./delivery_when.client";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** «نستلم طلبات اليوم لحد الساعة 2» under the chips while today is open. */
  show_cutoff: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "متى تريده؟", en: "When do you want it?", ku: "کەی دەتەوێت؟" },
  show_cutoff: true,
};

function DeliveryWhenRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const schedule = ctx.tenant.store_config_v2?.commerce?.delivery_schedule;
  if (!schedule || schedule.enabled !== true) return null;
  return (
    <DeliveryWhenClient
      tenantId={ctx.tenant.id}
      schedule={schedule}
      heading={resolveI18n(props.heading_i18n, ctx.runtime.locale)}
      showCutoff={props.show_cutoff}
      locale={ctx.runtime.locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "delivery_when",
  category: "conversion",
  name: { en: "Delivery time", ar: "وقت التوصيل" },
  description: {
    en: "Today or tomorrow, and which window: the store's open delivery times as chips the shopper taps.",
    ar: "اليوم لو باچر، وبأي وقت: مواعيد توصيلك المفتوحة كأزرار يختار منها الزبون.",
  },
  thumbnail: "/sections/delivery_when.svg",
  valid_on: ["home", "cart"],
  schema,
  defaultProps,
  render: DeliveryWhenRender,
};

registerSection(definition);
export default definition;
