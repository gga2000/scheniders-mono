// =====================================================================
// Section — doily_steps
// =====================================================================
// How an order goes, on round scalloped papers that overlap down the page
// like the ones under the sweets, and turn a little as it scrolls. When a
// shop explains a step at length, its words lie on scalloped cards instead,
// which are as high as the words need.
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
import { fitsDoily } from "./doily-fit";
import { DOILY_STEPS_CSS } from "./doily-steps.styles";
import { Scallop } from "./scallop";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون توصلك؟", en: "How it reaches you", ku: "چۆن دەگاتە لات؟" },
  steps: ORDER_STEPS,
};

function DoilyStepsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const steps = resolveSteps(props.steps, locale);
  if (steps.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  const onCards = !steps.every((s) => fitsDoily(s.title, s.body));
  return (
    <section className={cn("t4ds", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="doily-steps" css={DOILY_STEPS_CSS} />
      {heading && <Title text={heading} field="heading_i18n" />}
      <ol data-cards={onCards || undefined}>
        {steps.map((s, i) => (
          <li key={s.field}>
            {!onCards && <Scallop bumps={24} />}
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
  type: "doily_steps",
  category: "trust",
  name: { en: "Order steps on paper doilies", ar: "خطوات الطلب على ورق الصواني" },
  description: {
    en: "The steps of an order on round scalloped papers that turn as the page scrolls.",
    ar: "خطوات الطلب على ورق مدوّر مقصوص، يدور شوية ويا نزول الصفحة.",
  },
  showsWhen: { en: "Needs a step with a title.", ar: "يحتاج خطوة وحدة عالأقل مكتوب عنوانها." },
  thumbnail: "/sections/doily_steps.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: DoilyStepsRender,
};

registerSection(definition);
export default definition;
