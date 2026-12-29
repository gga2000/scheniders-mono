// =====================================================================
// Section — big_facts
// =====================================================================
// What the shop wrote about a product, on one deep colour: its line set
// large, then each fact with its number as large as a title. Longer words
// follow as text. A product with nothing written shows nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { writtenAmount } from "../t2/kit";
import { productStory } from "../t4/shell/product-story";
import { StoryExtras } from "../t4/shell/story-extras";
import { wayOf } from "./hero";

const CSS = `
.bk-bf{background:var(--bk-secondary);color:var(--bk-on-secondary);padding:clamp(3rem,13vw,6.5rem) 1.25rem}
.bk-bf-in{max-width:72rem;margin-inline:auto;display:grid;gap:clamp(2rem,8vw,4rem)}
.bk-bf h2{font-weight:700;font-size:1.0625rem;line-height:1.6;opacity:.8;margin-bottom:.5rem}
.bk-bf-lead{font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:clamp(1.8rem,7.8vw,3.75rem);line-height:1.42;text-wrap:pretty}
.bk-bf-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.9rem 1.25rem}
.bk-bf-facts>div{min-width:0}
.bk-bf-facts>[data-long]{grid-column:span 2}
.bk-bf-facts dt{font-size:1rem;line-height:1.6;opacity:.85}
.bk-bf-facts dd{font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:clamp(1.35rem,6vw,2.1rem);line-height:1.35;overflow-wrap:anywhere}
.bk-bf-facts dd b{font-family:var(--number5,inherit);font-weight:inherit;font-size:clamp(3.6rem,17.5vw,6.5rem);line-height:1.05;letter-spacing:-.02em}
.bk-bf-facts dd small{font-size:1.25rem;margin-inline-start:.4rem}
.bk-bf-notes{display:grid;gap:1.5rem}
.bk-bf-notes h3{font-weight:700;font-size:1.25rem;line-height:1.5}
.bk-bf-notes p,.bk-bf .t4st-more{font-size:1.0625rem;line-height:1.85}
.bk-bf .t4st-more{display:grid;gap:.75rem;max-width:42rem}
.bk-bf .t4st-more dl>div{display:flex;gap:.75rem}
@media (min-width:760px){
.bk-bf-lead{max-width:20em}
.bk-bf-facts{grid-template-columns:repeat(auto-fit,minmax(12rem,1fr));gap:2.5rem 3rem}
.bk-bf-facts>[data-long]{grid-column:auto}
.bk-bf-notes{grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));gap:2rem 3rem}
}
`;

const schema = z.object({
  heading_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {};

/** A highlight this short is a fact and its value, not a sentence. */
const FACT_MAX = 26;
/** A value longer than this takes the whole width of a phone. */
const HALF_MAX = 11;

function BigFactsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const story = ctx.product ? productStory(ctx.product, locale) : null;
  if (!story) return null;
  const isFact = (f: { title: string; body: string }) => f.title !== "" && f.body !== "" && f.body.length <= FACT_MAX;
  const facts = [...story.features.filter(isFact).map((f) => ({ name: f.title, value: f.body })), ...story.facts];
  const notes = story.features.filter((f) => !isFact(f));
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className={cn("bk-bf", wayOf(readsRtl(locale)))}>
      <style href="bk-big-facts" precedence="bk-sections">
        {CSS}
      </style>
      <div className="bk-bf-in">
        {(heading || story.lead) && (
          <div>
            {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
            {story.lead && <p className="bk-bf-lead">{story.lead}</p>}
          </div>
        )}
        {facts.length > 0 && (
          <dl className="bk-bf-facts">
            {facts.map(({ name, value }) => {
              const amount = writtenAmount(value);
              return (
                <div key={name} data-long={(!amount && value.length > HALF_MAX) || undefined}>
                  <dt>{name}</dt>
                  <dd>
                    {amount ? (
                      <>
                        <b>
                          <bdi>{amount.number}</bdi>
                        </b>
                        <small>{amount.unit}</small>
                      </>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {notes.length > 0 && (
          <div className="bk-bf-notes">
            {notes.map((n) => (
              <div key={n.title + n.body}>
                {n.title && <h3>{n.title}</h3>}
                {n.body && <p>{n.body}</p>}
              </div>
            ))}
          </div>
        )}
        <StoryExtras story={{ ...story, facts: [] }} locale={locale} />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "big_facts",
  category: "story",
  name: { en: "Product in big numbers", ar: "المنتج بالأرقام" },
  description: {
    en: "Your product's description set large, then its facts with their numbers as big as a title. Hidden when the product has nothing written.",
    ar: "وصف المنتج بخط كبير، وبعده مواصفاته وأرقامها بحجم العنوان. إذا المنتج ما بيه شي مكتوب، ما يطلع.",
  },
  thumbnail: "/sections/big_facts.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: BigFactsRender,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
