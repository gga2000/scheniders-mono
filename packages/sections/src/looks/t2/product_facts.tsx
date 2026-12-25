// =====================================================================
// Section — product_facts
// =====================================================================
// What a product is, in the shop's own words, then its facts as a table:
// its attributes, and its highlight cards when it has none. Longer
// highlight cards read as short paragraphs under the table. The table is
// drawn by the look the store wears (`style`); nothing is invented, and a
// product with neither words nor facts shows nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { cn } from "../../helpers/utils";
import { flow, productSpecs } from "./kit";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** "tiles" = numbers in tiles; "rows" = a ruled list; "plate" = a framed
   *  maker's plate. */
  style: z.enum(["tiles", "rows", "plate"]),
  show_description: z.boolean(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
  style: "rows",
  show_description: true,
};

const BOX: Record<Props["style"], string> = {
  tiles: "grid grid-cols-2 gap-1.5 [&>div:last-child:nth-child(odd)]:col-span-2",
  rows: "border-t border-bk-ink/20",
  plate: "rounded-bk-card border-2 border-current p-1.5 [&>div:last-child]:border-0",
};
const ROW: Record<Props["style"], string> = {
  tiles: "flex min-h-24 flex-col justify-between gap-3 rounded-[20px] bg-bk-surface-alt p-4",
  rows: "flex items-baseline justify-between gap-6 border-b border-bk-ink/20 py-3.5",
  plate: "flex items-baseline justify-between gap-6 border-b border-bk-ink/25 px-3 py-2.5",
};

function ProductFacts({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const { locale } = ctx.runtime;
  const specs = productSpecs(p, locale).slice(0, 16);
  const said = new Set(specs.map((s) => s.key));
  const notes = (p.feature_cards ?? []).filter((f) => f.title.trim() && f.body.trim() && !said.has(f.title.trim()));
  const text = props.show_description ? (p.description?.trim() ?? "") : "";
  if (specs.length === 0 && notes.length === 0 && !text) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();
  return (
    <section className="px-4 py-4">
      <div className={cn("mx-auto max-w-xl text-bk-ink", flow(locale))}>
        {text && <p className="whitespace-pre-line font-bk-body text-[16px] leading-[1.9]">{text}</p>}
        {specs.length > 0 && (
          <>
            {heading && (
              <h2 data-i18n-field="heading_i18n" className="mb-3 mt-7 font-bk-display text-[22px] font-bold leading-snug">
                {heading}
              </h2>
            )}
            <dl data-facts={props.style} className={BOX[props.style]}>
              {specs.map((s) => (
                <div key={s.key} className={ROW[props.style]}>
                  <dt className="shrink-0 font-bk-body text-[13px] opacity-70">{s.label}</dt>
                  <dd className={cn("font-bk-display font-bold leading-snug", props.style === "tiles" ? "text-[20px]" : "text-end text-[16px]")}>
                    <bdi>{s.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {notes.map((n) => (
          <div key={n.title} className="mt-6">
            <h3 className="font-bk-display text-[18px] font-bold">{n.title}</h3>
            <p className="mt-1 whitespace-pre-line font-bk-body text-[15px] leading-[1.9]">{n.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_facts",
  category: "content",
  name: { en: "Description and facts", ar: "الوصف والمواصفات" },
  description: {
    en: "The product's description, then its facts as tiles, a list or a maker's plate.",
    ar: "وصف المنتج، وبعده مواصفاته كمربعات أو قائمة أو لوحة مصنع.",
  },
  showsWhen: { en: "Shows on products that have a description, details or notes.", ar: "يظهر بالمنتجات اللي عليها وصف أو مواصفات أو ملاحظات.", at: "products", waitsFor: "product" },
  thumbnail: "/sections/product_facts.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductFacts,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
