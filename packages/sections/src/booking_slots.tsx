// =====================================================================
// Section — booking_slots
// =====================================================================
// The last step of a booking: «يا يوم ويا ساعة؟». A strip of the days
// ahead (closed and full days marked, the free count on the rest), then
// that day's times grouped into morning, afternoon and evening. A time is
// offered only when every chosen service fits before closing and before
// the next booking, after the store's minimum notice; booked times are
// struck through. Draws nothing until the store has services and opening
// hours, so it never offers a time the shop did not set.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { BookingSlotsClient } from "./booking_slots.lazy";
import { bookingServices, storeBookingSettings } from "./helpers/booking-services";
import { bookingString } from "./helpers/booking-strings";
import { BOOKING_CSS } from "./helpers/booking-ui";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** The "free / booked" key under the times. */
  show_legend: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "يا يوم ويا ساعة؟", en: "Which day and time?", ku: "کام ڕۆژ و کام کات؟" },
  show_legend: true,
};

function BookingSlotsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const services = bookingServices(ctx.products);
  const settings = storeBookingSettings(ctx.tenant);
  if (services.length === 0 || !settings) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <style href="bk-booking" precedence="bk-sections">
        {BOOKING_CSS}
      </style>
      <BookingSlotsClient
        tenantId={ctx.tenant.id}
        services={services}
        settings={settings}
        heading={resolveI18n(props.heading_i18n, locale).trim() || bookingString("when_heading", locale)}
        showLegend={props.show_legend}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "booking_slots",
  anchor: "book-when",
  category: "products",
  name: { en: "Day and time", ar: "اليوم والوكت" },
  description: {
    en: "The days ahead and their free times, worked out from your opening hours, your staff and how long the chosen services take. Booked times are struck through.",
    ar: "الأيام الجاية وأوقاتها الفاضية، تنحسب من أوقات دوامك وموظفينك وطول الخدمات المختارة. الأوقات المحجوزة مشطوبة.",
  },
  thumbnail: "/sections/booking_slots.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: BookingSlotsRender,
};

registerSection(definition);
export default definition;
