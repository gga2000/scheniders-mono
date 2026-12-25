// =====================================================================
// Section — floor_plan_steps
// =====================================================================
// How an order reaches the shopper, drawn as the plan of a house: a dotted
// way from the street, through the front door, to the living room, with a
// numbered mark for each step beside it. The steps say what every store
// on the platform does; the merchant rewrites them.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { ORDER_STEPS, resolveSteps } from "../shell/order-steps";
import { Title } from "../shell/title";
import { HousePlan } from "./house-plan";
import { PLAN_STEPS_CSS } from "./plan-steps.styles";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "من الشارع لغرفتك", en: "From the street to your room", ku: "لە شەقامەوە بۆ ژوورەکەت" },
  steps: ORDER_STEPS,
};

function FloorPlanStepsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const steps = resolveSteps(props.steps, locale);
  if (steps.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className={cn("t4ps", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="plan-steps" css={PLAN_STEPS_CSS} />
      {heading && <Title text={heading} field="heading_i18n" />}
      <HousePlan steps={steps.length} />
      <ol>
        {steps.map((s, i) => (
          <li key={s.title}>
            <b>{i + 1}</b>
            <h3 data-i18n-field={`${s.field}.title_i18n`}>{s.title}</h3>
            {s.body && <p data-i18n-field={`${s.field}.body_i18n`}>{s.body}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "floor_plan_steps",
  category: "trust",
  name: { en: "Order steps on a house plan", ar: "خطوات الطلب على خريطة بيت" },
  description: {
    en: "The steps from the order to the shopper's room, walked on a drawn house plan as they scroll.",
    ar: "الخطوات من الطلب لغرفة الزبون، تنمشي على خريطة بيت مرسومة وهو ينزل.",
  },
  showsWhen: { en: "Needs a step with a title.", ar: "يحتاج خطوة وحدة عالأقل مكتوب عنوانها." },
  thumbnail: "/sections/floor_plan_steps.svg",
  valid_on: ["home", "product", "about"],
  schema,
  defaultProps,
  render: FloorPlanStepsRender,
};

registerSection(definition);
export default definition;
