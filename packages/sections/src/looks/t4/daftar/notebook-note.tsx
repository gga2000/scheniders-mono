// =====================================================================
// Section — notebook_note
// =====================================================================
// A page of a ruled exercise book: every line of text sits on a rule, a
// photo is taped in, and numbered lines carry their numbers in the red
// margin. It tells the shop's story or how an order goes.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { resolveSteps } from "../shell/order-steps";
import { Photo } from "../shell/photo";
import { NOTE_CSS } from "./notebook-note.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  image_url: z.string().describe("image"),
  /** Numbered lines, e.g. how an order goes. Empty = none. */
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(6),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شغل إيد", en: "Made by hand", ku: "کاری دەست" },
  body_i18n: {
    ar: "ورق وخيط وصبر. كل قطعة تنشغل وحدها، فلا تستغرب إذا لگيت بيها فرق بسيط عن أختها.",
    en: "Paper, thread and patience. Each piece is made on its own, so expect a small difference from its sister.",
    ku: "کاغەز و دەزوو و ئارامگری. هەر پارچەیەک بە تەنیا دروست دەکرێت، بۆیە جیاوازییەکی بچووک ئاساییە.",
  },
  image_url: "/example-products/looks/t4_daftar/binding.webp",
  steps: [],
  cta_label_i18n: undefined,
  cta_href: "/products",
};

function NotebookNoteRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const body = resolveI18n(props.body_i18n, locale);
  const cta = resolveI18n(props.cta_label_i18n, locale);
  const steps = resolveSteps(props.steps, locale);
  return (
    <section className={cn("t4nn", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="notebook-note" css={NOTE_CSS} />
      <div className="t4nn-in">
        {props.image_url && (
          <div className="t4nn-photo">
            <span className="t4n-tape" aria-hidden="true" />
            <Photo src={props.image_url} alt="" sizes="(max-width: 899px) 80vw, 400px" />
          </div>
        )}
        <div>
          {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
          {body && (
            <p className="t4nn-body" data-i18n-field="body_i18n">
              {body}
            </p>
          )}
          {steps.length > 0 && (
            <ol>
              {steps.map((step) => (
                <li key={step.title}>
                  <b data-i18n-field="title_i18n">{step.title}</b>
                  {step.body && <p data-i18n-field="body_i18n">{step.body}</p>}
                </li>
              ))}
            </ol>
          )}
          {cta && (
            <StoreLink href={props.cta_href || "/products"} className="t4nn-go" data-i18n-field="cta_label_i18n">
              {cta}
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "notebook_note",
  category: "story",
  name: { en: "Notebook page", ar: "صفحة دفتر" },
  description: {
    en: "A ruled page with a red margin: words on the lines, a taped photo and numbered lines if you want them.",
    ar: "صفحة مسطّرة بحاشية حمرة: الكلام على السطور، صورة ملصوقة، وسطور مرقّمة إذا تريد.",
  },
  thumbnail: "/sections/notebook_note.svg",
  valid_on: ["home", "about", "faq"],
  schema,
  defaultProps,
  render: NotebookNoteRender,
};

registerSection(definition);
export default definition;
