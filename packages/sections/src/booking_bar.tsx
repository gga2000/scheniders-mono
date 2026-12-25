// =====================================================================
// Section — booking_bar
// =====================================================================
// The glass bar that rises once a service is chosen: what is being booked,
// when, and for how much, with one button. Before a time is picked the
// button takes the shopper to the times; after, it opens the confirm sheet:
// the booking as a ticket, then name and phone only. The server re-checks
// the time under a lock, so two shoppers tapping the same time cannot both
// get it; the one who loses is shown the next free times right there.
// Nothing is paid now: the shop is paid at the visit.
// =====================================================================

import { z } from "zod";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { BookingBarClient } from "./booking_bar.lazy";
import { bookingServices, storeBookingSettings } from "./helpers/booking-services";
import { BOOKING_CSS } from "./helpers/booking-ui";

const schema = z.object({
  /** An optional note field in the confirm sheet. */
  show_notes: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_notes: false };

function BookingBarRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const services = bookingServices(ctx.products);
  const settings = storeBookingSettings(ctx.tenant);
  if (services.length === 0 || !settings) return null;
  return (
    <>
      <style href="bk-booking" precedence="bk-sections">
        {BOOKING_CSS}
      </style>
      <BookingBarClient tenantId={ctx.tenant.id} services={services} showNotes={props.show_notes} locale={ctx.runtime.locale} />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "booking_bar",
  overlay: true,
  category: "conversion",
  name: { en: "Booking bar", ar: "شريط الحجز" },
  description: {
    en: "A bar that rises once a service is chosen and opens the confirm sheet: the booking as a ticket, then name and phone. Paid at the shop.",
    ar: "شريط يطلع أول ما تنختار خدمة ويفتح ورقة التأكيد: الحجز كتذكرة، بعدين الاسم والرقم. الدفع بالمحل.",
  },
  thumbnail: "/sections/booking_bar.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: BookingBarRender,
};

registerSection(definition);
export default definition;
