// =====================================================================
// Section — booking_service
// =====================================================================
// A service's own page in the Booking template: its minutes (the price is
// the info block's, above), and one button, «احجز هالخدمة», that goes to the booking on the home page
// with this service already chosen. There is no cart and no delivery for
// a service. Draws nothing for a product that is not a bookable service.
// =====================================================================

import { z } from "zod";
import { isBookableService } from "@scheniders/shared";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { bookingString } from "./helpers/booking-strings";
import { storeBookingSettings } from "./helpers/booking-services";
import { ICONS, Icon } from "./helpers/booking-ui";
import { readsRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

const schema = z.object({
  /** The calm line under the button: time next, pay at the shop. */
  show_pay_line: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_pay_line: true };

function BookingServiceRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p || !isBookableService(p) || !storeBookingSettings(ctx.tenant)) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  return (
    <section data-booking-service className="mx-auto max-w-xl px-[18px] pt-5">
      <div className={cn("flex items-center gap-2.5", rtl && "[direction:rtl]")}>
        <span
          className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-bk-body text-[13px] font-semibold", rtl && "[direction:rtl]")}
          style={{ background: "var(--bk-primary-soft, #e4f0eb)", color: "var(--bk-primary-active, #0b5a54)" }}
        >
          <Icon d={ICONS.clock} className="size-4" />
          <span data-i18n-field>{bookingString("minutes", locale, { n: p.duration_minutes ?? 0 })}</span>
        </span>
      </div>
      <StoreLink
        href={`/?service=${encodeURIComponent(p.id)}#book`}
        data-booking-book-this
        className={cn("mt-4 flex h-[58px] w-full items-center justify-center gap-2 rounded-full font-bk-display text-lg font-semibold", rtl && "[direction:rtl]", PRESSABLE)}
        style={{ background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" }}
      >
        <Icon d={ICONS.calendar} className="size-5" />
        <span data-i18n-field>{bookingString("book_this", locale)}</span>
      </StoreLink>
      {props.show_pay_line && (
        <p className={cn("mt-3 flex items-start gap-2 font-bk-body text-[12.5px] leading-[1.7] text-bk-ink-soft", rtl && "[direction:rtl] text-right")}>
          <Icon d={ICONS.shield} className="mt-0.5 size-[17px] text-bk-success" />
          <span data-i18n-field>{bookingString("pdp_pay", locale)}</span>
        </p>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "booking_service",
  category: "conversion",
  name: { en: "Book this service", ar: "احجز هالخدمة" },
  description: {
    en: "On a service's page: its minutes and a button to book it, which opens the booking with this service chosen.",
    ar: "بصفحة الخدمة: دقايقها وزر يحجزها، يفتح الحجز وهالخدمة مختارة.",
  },
  thumbnail: "/sections/booking_service.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: BookingServiceRender,
};

registerSection(definition);
export default definition;
