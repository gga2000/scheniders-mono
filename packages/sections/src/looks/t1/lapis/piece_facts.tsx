// =====================================================================
// Section — piece_facts
// =====================================================================
// What a jeweller is asked first: the piece in the shop's own words, then
// metal, karat, weight, stone. Each fact is the product's own attribute as
// the merchant wrote it, value large and name small, cut into one sunk strip.
// Nothing is worked out or assumed: no attributes, no strip; no description
// either, no section.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { lapisString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Which attributes, by key, in this order; empty = all the product has. */
  attribute_keys: z.array(z.string()),
  /** The product's description and its short points, above the facts. */
  show_description: z.boolean(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "عن القطعة", en: "About the piece", ku: "دەربارەی پارچەکە" },
  attribute_keys: [],
  show_description: true,
};

function factValue(attr: ResolvedProductAttribute, locale: LocaleCode): string {
  switch (attr.kind) {
    case "enum":
      return resolveI18n(attr.option.label_i18n, locale) || attr.value;
    case "range":
      return `${attr.value} ${resolveI18n(attr.def.unit_i18n, locale)}`.trim();
    case "boolean":
      return lapisString(attr.value ? "yes" : "no", locale);
    case "text":
      return resolveI18n(attr.value, locale);
    case "group_list":
      return Object.values(attr.value).flat().join("، ");
  }
}

function PieceFacts({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const all = ctx.product?.attributes ?? [];
  const chosen = props.attribute_keys.length > 0 ? props.attribute_keys.flatMap((k) => all.find((a) => a.def.key === k) ?? []) : all;
  const facts = chosen
    .map((a) => ({ key: a.def.key, name: resolveI18n(a.def.name_i18n, locale) || a.def.key, value: factValue(a, locale).trim() }))
    .filter((f) => f.value);
  const description = props.show_description ? (ctx.product?.description?.trim() ?? "") : "";
  const points = props.show_description ? (ctx.product?.feature_cards ?? []) : [];
  if (facts.length === 0 && !description && points.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale).trim();

  return (
    <section data-piece-facts className="px-4 py-bk-md">
      <div className={cn("mx-auto max-w-xl", readsRtl(locale) && "[direction:rtl]")}>
        {heading && (
          <h2 data-i18n-field="heading_i18n" className="mb-2 font-bk-display text-2xl font-medium text-bk-ink">
            {heading}
          </h2>
        )}
        {description && <p className="whitespace-pre-line font-bk-body text-base leading-[1.9] text-bk-ink/90">{description}</p>}
        {points.length > 0 && (
          <ul className="mt-4 grid gap-3">
            {points.map((f) => (
              <li key={f.title} className="font-bk-body text-[0.9375rem] leading-relaxed text-bk-ink-soft">
                <b className="font-semibold text-bk-ink">{f.title}</b>
                <br />
                {f.body}
              </li>
            ))}
          </ul>
        )}
        {facts.length > 0 && (
          <dl className="lz-facts mt-5">
            {facts.map((f) => (
              <div key={f.key} className="flex min-w-0 flex-col-reverse justify-end gap-0.5 px-4 py-3.5">
                <dt className="font-bk-body text-[0.8125rem] text-bk-ink-soft">{f.name}</dt>
                <dd className="break-words font-bk-body text-lg font-semibold leading-snug text-bk-ink">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "piece_facts",
  category: "content",
  name: { en: "About the piece", ar: "عن القطعة" },
  description: {
    en: "The product's description, then its metal, karat, weight and stone as large facts. Shows only what the product has.",
    ar: "وصف القطعة، وبعده المعدن والعيار والوزن والحجر بخط واضح. يظهر بس اللي مكتوب على المنتج.",
  },
  thumbnail: "/sections/piece_facts.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PieceFacts,
  needsProductAttributes: true,
};

registerSection(definition);
export default definition;
