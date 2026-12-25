// =====================================================================
// Section — perfume_story
// =====================================================================
// The merchant's words about the perfume, set large, and its facts in the
// same heavy letters: who it is for, its family, its size. A fact that is
// a point on a scale (4 out of 5) is counted in drops. The notes are not
// repeated here: they float in the bottle above.
//
// Prints only what the product has; with nothing written it draws nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { TINT_ATTRIBUTE_KEY } from "../../../helpers/product-tint";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import type { Product } from "../../../types";
import { FillPhoto, PHOTO_EDGE, say } from "../shared";
import { CLEAR_DROP } from "./drops";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** Show the product's second photo beside its words. */
  show_second_photo: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "عن العطر", en: "About it", ku: "دەربارەی بۆنەکە" },
  show_second_photo: true,
};

const CSS = `
.drop-count{display:flex;flex:none;gap:.28rem}
.drop-count i{width:1.2rem;height:1.2rem;border-radius:999px;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--bk-ink) 22%,transparent)}
.drop-count i[data-full]{box-shadow:none;background:url(${CLEAR_DROP}) center/contain}
@media (min-width:1024px){.drop-count{gap:.4rem}.drop-count i{width:1.6rem;height:1.6rem}}
`;

interface Fact {
  key: string;
  value: string;
  name: string;
}

interface Scale {
  key: string;
  name: string;
  /** How many of the drops are full. */
  full: number;
  of: number;
  said: string;
}

/** A scale up to ten has a drop for each point; a longer one has ten. */
function countDrops(value: number, min: number, max: number): Pick<Scale, "full" | "of"> {
  if (Number.isInteger(max) && max > 1 && max <= 10) return { full: Math.round(value), of: max };
  return { full: Math.round(((value - min) / (max - min)) * 10), of: 10 };
}

const yes = (on: boolean, locale: LocaleCode) => (on ? say(locale, "نعم", "Yes") : say(locale, "لا", "No"));

/** The product's own facts, each as one big word and what it answers. */
export function factsOf(p: Product, locale: LocaleCode): { facts: Fact[]; scales: Scale[]; long: Fact[] } {
  const facts: Fact[] = (p.feature_cards ?? []).flatMap((c, i) => (c.title.trim() ? [{ key: `card-${i}`, value: c.title.trim(), name: c.body.trim() }] : []));
  const scales: Scale[] = [];
  const long: Fact[] = [];
  for (const a of p.attributes ?? []) {
    if (a.def.key === TINT_ATTRIBUTE_KEY || a.def.key === "notes") continue;
    const name = resolveI18n(a.def.name_i18n, locale) || a.def.key;
    if (a.kind === "range" && a.def.range_max > a.def.range_min && !resolveI18n(a.def.unit_i18n, locale)) {
      const { range_min: min, range_max: max } = a.def;
      scales.push({ key: a.def.key, name, ...countDrops(a.value, min, max), said: say(locale, `${a.value} من ${max}`, `${a.value} out of ${max}`) });
      continue;
    }
    const value = valueOf(a, locale);
    if (value) (value.length > 26 ? long : facts).push({ key: a.def.key, value, name });
  }
  return { facts, scales, long };
}

function valueOf(a: ResolvedProductAttribute, locale: LocaleCode): string {
  switch (a.kind) {
    case "enum":
      return resolveI18n(a.option.label_i18n, locale) || a.value;
    case "range":
      return `${a.value} ${resolveI18n(a.def.unit_i18n, locale)}`.trim();
    case "boolean":
      return yes(a.value, locale);
    case "text":
      return resolveI18n(a.value, locale).trim();
    case "group_list":
      return a.def.group_keys.flatMap((g) => a.value[g.key] ?? []).join(say(locale, "، ", ", "));
  }
}

function PerfumeStoryRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const text = p.description?.trim() ?? "";
  const { facts, scales, long } = factsOf(p, locale);
  const photo = props.show_second_photo ? (p.gallery_urls ?? []).find((u) => u && u !== p.image_url) : undefined;
  const hasFacts = facts.length + scales.length + long.length > 0;
  if (!text && !hasFacts && !photo) return null;
  const heading = (text && p.description_title?.trim()) || resolveI18n(props.heading_i18n, locale);
  return (
    <section data-perfume-story="" className={cn("text-bk-ink", rtl ? "text-right" : "text-left")}>
      <style href="bk-perfume-story" precedence="bk-sections">{CSS}</style>
      <div className={cn("mx-auto max-w-[84rem] px-5 py-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-20 lg:px-8 lg:py-24", rtl && "[direction:rtl]")}>
        <div>
          {heading && <h2 className="text-balance font-bk-display text-[2.9rem] font-black leading-none lg:text-[5rem]">{heading}</h2>}
          {text && <p className="mt-4 max-w-[46ch] whitespace-pre-line text-pretty text-lg leading-[1.8] lg:mt-6 lg:text-[1.35rem]">{text}</p>}
        </div>
        {hasFacts && (
          <div className={cn("mt-9 lg:mt-2", photo && "lg:col-start-1 lg:mt-12")}>
            {facts.length > 0 && (
              <ul className="grid grid-cols-2 gap-x-6 gap-y-6 lg:gap-y-9">
                {facts.map((f) => (
                  <li key={f.key}>
                    <span className="block text-balance font-bk-display text-[1.75rem] font-extrabold leading-[1.3] lg:text-[2.4rem]">{f.value}</span>
                    {f.name && <span className="mt-1 block text-bk-ink-soft">{f.name}</span>}
                  </li>
                ))}
              </ul>
            )}
            {scales.length > 0 && (
              <ul className="mt-8 grid gap-4 first:mt-0 lg:mt-11">
                {scales.map((s) => (
                  <li key={s.key} className="flex items-center justify-between gap-4 lg:justify-start lg:gap-8">
                    <span className="font-bk-display text-xl font-extrabold lg:min-w-28 lg:text-2xl">{s.name}</span>
                    <span role="img" aria-label={s.said} className="drop-count">
                      {Array.from({ length: s.of }, (_, i) => (
                        <i key={i} data-full={i < s.full ? "" : undefined} />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {long.length > 0 && (
              <dl className="mt-8 grid gap-5 first:mt-0">
                {long.map((f) => (
                  <div key={f.key}>
                    <dt className="font-bk-display text-xl font-extrabold lg:text-2xl">{f.name}</dt>
                    <dd className="mt-1 max-w-[52ch] whitespace-pre-line text-pretty leading-[1.8]">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
        {photo && (
          <div className={cn("relative mt-10 aspect-[4/5] overflow-hidden rounded-[1.6rem] bg-bk-surface-alt lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:rounded-[2rem]", PHOTO_EDGE)}>
            <FillPhoto src={photo} alt={p.name} sizes="(min-width:1024px) 600px, 100vw" />
          </div>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "perfume_story",
  category: "products",
  name: { en: "About the perfume", ar: "عن العطر" },
  description: {
    en: "The product's description in large letters, then its facts: who it is for, its size, and scales counted in drops. Shows only what the product has.",
    ar: "وصف العطر بخط كبير، وبعده تفاصيله: لمن، حجمه، والمقاييس معدودة بقطرات. يبين بس اللي مكتوب بالمنتج.",
  },
  thumbnail: "/sections/perfume_story.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: PerfumeStoryRender,
};

registerSection(definition);
export default definition;
