// =====================================================================
// Section — pdp_info_tabs
// =====================================================================
// Tabbed content panel for the PDP. Default tabs are
// Description / Specs / Shipping / Returns, each with its own i18n rich
// body. Reads runtime.product so the Description tab can fall back to
// product.description when no override is set.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { INFO_TAB_TOPICS } from "./helpers/promise-fields";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { PdpInfoTabsRender } from "./pdp_info_tabs.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  tabs: z.array(
    z.object({
      key: z.string(),
      label_i18n: i18nStringSchema,
      body_i18n: i18nStringOptional,
    }),
  ),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  tabs: [
    {
      key: "description",
      label_i18n: { en: "Description", ar: "الوصف", ku: "وەسف" },
      body_i18n: undefined,
    },
    {
      key: "specs",
      label_i18n: { en: "Specs", ar: "المواصفات", ku: "تایبەتمەندییەکان" },
      body_i18n: {
        en: "Material, dimensions, and care details.",
        ar: "تفاصيل المواد والأبعاد والعناية.",
        ku: "وردەکاری کەرەستە و پێوانە و چاودێری.",
      },
    },
    {
      key: "shipping",
      label_i18n: { en: "Shipping", ar: "الشحن", ku: "ناردن" },
      // The store writes it from its settings: the delivery time the shop
      // set, and where the fee shows.
      body_i18n: undefined,
    },
    {
      key: "returns",
      label_i18n: { en: "Returns", ar: "الإرجاع", ku: "گەڕاندنەوە" },
      // The store writes it from its settings (returnsLine): the return
      // window the shop set, else what the shopper can do without one.
      body_i18n: undefined,
    },
  ],
};

const definition: SectionDefinition<Props> = {
  type: "pdp_info_tabs",
  category: "page",
  name: { en: "Info tabs", ar: "تبويبات المعلومات" },
  description: {
    en: "Tabbed Description / Specs / Shipping / Returns panel for PDP.",
    ar: "لوحة تبويبات الوصف والمواصفات والشحن والإرجاع لصفحة المنتج.",
  },
  thumbnail: "/sections/pdp_info_tabs.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: withClientContext(PdpInfoTabsRender),
  withCurrentCopy: withPromiseCopy<Props>("pdp_info_tabs"),
  promiseFields: { "tabs[].body_i18n": { kind: "topic_body", key: "key", topics: INFO_TAB_TOPICS } },
};

registerSection(definition);
export default definition;
