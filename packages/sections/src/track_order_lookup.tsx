// =====================================================================
// Section — track_order_lookup
// =====================================================================
// Simple phone + order-number lookup form. Posts the lookup to the
// runtime `onTrack` handler when provided; otherwise navigates to the
// /track page with the values as query params. Unlike `order_tracker`,
// this section never renders a status timeline — it is just the form.
// The phone is required; the order number is optional, because the
// lookup API lists a phone's latest orders.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { TrackOrderLookupRender } from "./track_order_lookup.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  subheading_i18n: i18nStringOptional,
  submit_label_i18n: i18nStringSchema,
  redirect_path: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Track your order", ar: "تتبّع طلبك", ku: "شوێن داواکارییەکەت بکەوە" },
  subheading_i18n: {
    en: "Enter the phone number you ordered with, and the order number if you have it, to see where your order is.",
    ar: "اكتب رقم الموبايل اللي طلبت بيه، ورقم الطلب إذا عندك، حتى تشوف وين وصل طلبك.",
    ku: "ئەو ژمارە مۆبایلە بنووسە کە پێی داوات کردووە، و ژمارەی داواکاری ئەگەر هەتە، تا ببینیت داواکارییەکەت گەیشتووەتە کوێ.",
  },
  submit_label_i18n: { en: "Track", ar: "تتبّع", ku: "بەدوادا بچۆ" },
  redirect_path: "/track",
};

const definition: SectionDefinition<Props> = {
  type: "track_order_lookup",
  category: "page",
  name: { en: "Track order lookup", ar: "نموذج تتبّع الطلب" },
  description: {
    en: "Phone + order number lookup form for tracking orders.",
    ar: "نموذج بحث برقم الموبايل ورقم الطلب لتتبّع الطلبات.",
  },
  thumbnail: "/sections/track_order_lookup.svg",
  valid_on: ["track", "checkout_success", "home"],
  schema,
  defaultProps,
  render: withClientContext(TrackOrderLookupRender),
};

registerSection(definition);
export default definition;
