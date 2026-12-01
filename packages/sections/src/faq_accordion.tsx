// =====================================================================
// Section — faq_accordion
// =====================================================================
// Localised Q&A accordion. Wraps the existing `FaqAccordion` primitive
// after resolving the per-locale strings.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema } from "./_schema";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { FaqAccordionRender } from "./faq_accordion.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  items: z.array(
    z.object({
      q_i18n: i18nStringSchema,
      a_i18n: i18nStringSchema,
    }),
  ),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Frequently asked", ar: "الأسئلة الشائعة" },
  // The questions in the shopper's own words, as the templates ask them.
  items: [
    {
      q_i18n: {
        en: "How long does delivery take?",
        ar: "شكد يطول التوصيل؟",
      },
      // The store answers from the delivery times the shop set, and
      // leaves the question out until it sets one.
      a_i18n: {},
    },
    {
      q_i18n: { en: "Can I pay on delivery?", ar: "أكدر أدفع عند الاستلام؟" },
      a_i18n: {
        en: "Yes — cash on delivery is supported across Iraq.",
        ar: "إي، تدفع نقداً للمندوب لما يوصلك الطلب، بكل محافظات العراق.",
      },
    },
    {
      q_i18n: { en: "What is the return policy?", ar: "شنو سياسة الإرجاع؟" },
      // The store answers from its settings (returnsLine): the return
      // window the shop set, else what the shopper can do without one.
      a_i18n: {},
    },
  ],
};

const def: SectionDefinition<Props> = {
  type: "faq_accordion",
  category: "content",
  name: { en: "FAQ accordion", ar: "أسئلة شائعة" },
  description: {
    en: "Localised Q&A accordion with chunky bento cards.",
    ar: "أسئلة وأجوبة قابلة للطي في بطاقات مرتبة.",
  },
  thumbnail: "/sections/faq_accordion.svg",
  valid_on: ["faq", "home", "product"],
  schema,
  defaultProps,
  render: withClientContext(FaqAccordionRender),
  withCurrentCopy: withPromiseCopy<Props>("faq_accordion"),
  promiseFields: { "items[].a_i18n": { kind: "answer", question: "q_i18n" } },
};

registerSection(def);
export default def;
