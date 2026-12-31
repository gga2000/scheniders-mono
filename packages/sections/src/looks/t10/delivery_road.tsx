// =====================================================================
// Section — delivery_road
// =====================================================================
// How an order reaches the door, as a road that draws itself while the
// shopper scrolls: a stop for each step, a buyer's comment, and the shop's
// promise in gold. The same road a perfume's page shows (./road), here as a
// block of its own for the home page.
// =====================================================================

import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { RihlaMotion } from "./journey.lazy";
import { Road } from "./road";
import { roadSchema, type RoadProps } from "./settings";
import { COLUMN_CSS } from "./unit";

export type Props = RoadProps;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون يوصلك؟", en: "How does it reach you?" },
  steps: [
    { title_i18n: { ar: "تثبّت طلبك", en: "You place your order" }, body_i18n: { ar: "اسمك، رقمك وعنوانك وبس", en: "Your name, number and address, nothing more" } },
    { title_i18n: { ar: "نتصل بيك نأكّد", en: "We call you to confirm" } },
    { title_i18n: { ar: "يوصل لباب بيتك", en: "It comes to your door" }, body_i18n: { ar: "الدفع كاش عند الاستلام", en: "You pay cash when it arrives" } },
  ],
};

function DeliveryRoadRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  return (
    <div className="rh" data-rh-page="">
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <Road road={props} locale={locale} rtl={readsRtl(locale)} className="rh-ch rh-lone" />
      <RihlaMotion />
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "delivery_road",
  category: "trust",
  name: { en: "Delivery road", ar: "طريق التوصيل" },
  description: {
    en: "The steps of an order as a road that draws itself while the shopper scrolls, with a buyer's comment and your return promise in gold.",
    ar: "خطوات الطلب مرسومة كطريق ينرسم من ينزل الزبون، وياها تعليق زبون ووعدك بالإرجاع بلون ذهبي.",
  },
  thumbnail: "/sections/delivery_road.svg",
  valid_on: ["home", "about", "product"],
  schema: roadSchema,
  defaultProps,
  render: DeliveryRoadRender,
};

registerSection(definition);
export default definition;
