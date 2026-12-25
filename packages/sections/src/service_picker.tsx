// =====================================================================
// Section — service_picker
// =====================================================================
// Step 1 of a booking: the store's services as tappable cards, each with
// its photo, its minutes and its price. More than one can be chosen; the
// tally under the cards adds the minutes and prices up, and the time grid
// then shows only times long enough for all of them. A service is a
// product with type "service", booking switched on and a length in
// minutes; the section renders nothing until the store has one. On a
// category page it lists that category's services.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { ServicePickerClient } from "./service_picker.lazy";
import { bookingServices } from "./helpers/booking-services";
import { bookingString } from "./helpers/booking-strings";
import { BOOKING_CSS } from "./helpers/booking-ui";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  show_images: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شتحتاج اليوم؟", en: "What do you need today?", ku: "ئەمڕۆ چیت پێویستە؟" },
  sub_i18n: { ar: "تكدر تختار أكثر من خدمة", en: "You can pick more than one", ku: "دەتوانیت زیاتر لە یەک هەڵبژێریت" },
  show_images: true,
};

/** On a category page, that category's services (all of them when it has none). */
function servicesHere(ctx: SectionRenderContext) {
  const all = bookingServices(ctx.products);
  const c = ctx.category;
  if (!c) return all;
  const members = ctx.category_product_ids?.[c.id] ?? [];
  const ids = new Set(ctx.products.filter((p) => p.category_id === c.id || members.includes(p.id)).map((p) => p.id));
  const here = all.filter((s) => ids.has(s.id));
  return here.length > 0 ? here : all;
}

function ServicePickerRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const services = servicesHere(ctx);
  if (services.length === 0) return null;
  const locale = ctx.runtime.locale;
  return (
    <>
      <style href="bk-booking" precedence="bk-sections">
        {BOOKING_CSS}
      </style>
      <ServicePickerClient
        tenantId={ctx.tenant.id}
        services={services}
        heading={resolveI18n(props.heading_i18n, locale).trim() || bookingString("services_heading", locale)}
        sub={resolveI18n(props.sub_i18n, locale).trim()}
        showImages={props.show_images}
        locale={locale}
      />
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "service_picker",
  anchor: "book",
  category: "products",
  name: { en: "Service picker", ar: "اختيار الخدمات" },
  description: {
    en: "Your services as cards with their minutes and prices. Shoppers pick one or more, and the times below fit all of them.",
    ar: "خدماتك كبطاقات ويّا دقايقها وأسعارها. الزبون يختار وحدة أو أكثر، والأوقات تحت تنحسب على طولها كلها.",
  },
  thumbnail: "/sections/service_picker.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: ServicePickerRender,
};

registerSection(definition);
export default definition;
