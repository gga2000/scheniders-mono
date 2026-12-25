// =====================================================================
// Section — product_questions («أسئلة عن المنتج»)
// =====================================================================
// Questions shoppers asked about this product and the shop's answers, with
// a short form to ask one. A question shows only after the shop answers it
// and chooses to show it, and the phone number never does. The app fills
// `ctx.finding.questions`; without that list (the switch is off) nothing is
// drawn.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { ProductQuestionsClient } from "./product_questions.lazy";

const schema = z.object({ heading_i18n: i18nStringSchema });

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "أسئلة عن المنتج", en: "Questions about this product", ku: "پرسیار دەربارەی بەرهەمەکە" },
};

function ProductQuestionsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const questions = ctx.finding?.questions;
  if (!questions || !ctx.product) return null;
  const locale = ctx.runtime.locale;
  return (
    <ProductQuestionsClient
      // A move to another product starts a clean form.
      key={ctx.product.id}
      title={resolveI18n(props.heading_i18n, locale)}
      tenantId={ctx.tenant.id}
      productId={ctx.product.id}
      questions={questions}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_questions",
  category: "trust",
  name: { en: "Product questions", ar: "أسئلة عن المنتج" },
  description: {
    en: "Shoppers ask about the product and your answer helps the next one. Switch it on under Helping shoppers.",
    ar: "الزبون يسأل عن المنتج وجوابك يفيد اللي بعده. شغّله من مساعدة الزبون.",
  },
  thumbnail: "/sections/product_questions.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductQuestionsRender,
};

registerSection(definition);
export default definition;
