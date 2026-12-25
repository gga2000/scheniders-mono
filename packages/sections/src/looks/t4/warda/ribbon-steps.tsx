// =====================================================================
// Section — ribbon_steps
// =====================================================================
// What happens after an order, tied together by one satin ribbon that runs
// from its bow past every step.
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
import { Bow } from "./bow";
import { RIBBON_CSS } from "./ribbon-steps.styles";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).min(2).max(5),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون توصل؟", en: "How it gets there", ku: "چۆن دەگات؟" },
  steps: ORDER_STEPS,
};

/** The ribbon in a box 100 wide with 100 per step: it starts at the bow in
 *  the middle and swings to the side each step leaves free. */
export function ribbonPath(steps: number): string {
  let d = "M50 0C50 14 12 10 12 48V74";
  for (let i = 1; i < steps; i++) {
    const [from, to] = i % 2 === 1 ? [12, 88] : [88, 12];
    const y = i * 100;
    d += `C${from} ${y + 14} ${to} ${y + 2} ${to} ${y + 48}V${y + 74}`;
  }
  const last = steps % 2 === 1 ? 12 : 88;
  return `${d}C${last} ${steps * 100 - 12} ${last === 12 ? -8 : 108} ${steps * 100 + 4} ${last === 12 ? -20 : 120} ${steps * 100 + 14}`;
}

function RibbonStepsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const steps = resolveSteps(props.steps, locale);
  if (steps.length === 0) return null;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const d = ribbonPath(steps.length);
  return (
    <section className={cn("t4rs", rtl ? "[direction:rtl]" : "t4rs-ltr")}>
      <LookStyle id="ribbon-steps" css={RIBBON_CSS} />
      {heading && <Title text={heading} field="heading_i18n" />}
      <div className="t4rs-run">
        <svg className="t4rs-silk" viewBox={`0 0 100 ${steps.length * 100}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={d} stroke="var(--bk-primary)" strokeWidth="30" />
          <path d={d} stroke="color-mix(in srgb,var(--bk-on-primary) 45%,var(--bk-primary))" strokeWidth="21" />
          <path d={d} stroke="var(--bk-primary)" strokeWidth="19" />
        </svg>
        <Bow className="t4rs-bow" />
        <ol>
          {steps.map((step) => (
            <li key={step.title}>
              <h3 data-i18n-field={`${step.field}.title_i18n`}>{step.title}</h3>
              {step.body && <p data-i18n-field={`${step.field}.body_i18n`}>{step.body}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "ribbon_steps",
  category: "story",
  name: { en: "Steps on a ribbon", ar: "خطوات على شريط" },
  description: {
    en: "What happens after an order, joined by one satin ribbon that starts with a bow.",
    ar: "شنو يصير بعد الطلب، يربطهم شريط ساتان واحد يبدي بفيونكة.",
  },
  showsWhen: { en: "Needs a step with a title.", ar: "يحتاج خطوة وحدة عالأقل مكتوب عنوانها." },
  thumbnail: "/sections/ribbon_steps.svg",
  valid_on: ["home", "about", "faq"],
  schema,
  defaultProps,
  render: RibbonStepsRender,
};

registerSection(definition);
export default definition;
