// =====================================================================
// Section — staff_picker
// =====================================================================
// Step 2 of a booking: «ويّا منو؟». "Anyone free" first (the soonest time),
// then each active staff member the store added, with what they do. Someone
// who does not do every chosen service is greyed out. A shop of one (or a
// shop that added no staff) never sees this step: the section draws
// nothing, and the time grid numbers itself step 2.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { StaffPickerClient } from "./staff_picker.client";
import { bookingServices, storeBookingSettings } from "./helpers/booking-services";
import { bookingString } from "./helpers/booking-strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  /** The line under each name: the services they do. */
  show_services: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "ويّا منو؟", en: "With whom?", ku: "لەگەڵ کێ؟" },
  sub_i18n: {
    ar: "إذا ما يهمك، نختار اللي فاضي",
    en: "If you don't mind, we pick whoever is free",
    ku: "ئەگەر گرنگ نییە، ئەوەی بەتاڵە هەڵدەبژێرین",
  },
  show_services: true,
};

function StaffPickerRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const services = bookingServices(ctx.products);
  if (services.length === 0 || !storeBookingSettings(ctx.tenant)) return null;
  const locale = ctx.runtime.locale;
  return (
    <StaffPickerClient
      tenantId={ctx.tenant.id}
      services={services}
      heading={resolveI18n(props.heading_i18n, locale).trim() || bookingString("staff_heading", locale)}
      sub={resolveI18n(props.sub_i18n, locale).trim()}
      showServices={props.show_services}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "staff_picker",
  category: "products",
  name: { en: "Staff picker", ar: "اختيار الموظف" },
  description: {
    en: "Lets the shopper pick who does the service, or anyone free. Shows only when you have added two or more staff.",
    ar: "الزبون يختار منو يسويله الخدمة، أو أي واحد فاضي. يطلع بس إذا ضفت موظفين اثنين أو أكثر.",
  },
  thumbnail: "/sections/staff_picker.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: StaffPickerRender,
};

registerSection(definition);
export default definition;
