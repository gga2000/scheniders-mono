// =====================================================================
// Section — blister_pack
// =====================================================================
// The pharmacy counter: one question, one search field, and a real blister
// pack whose pills are the shop's needs. Pressing a pill pushes it out of
// the foil and opens its products. The store's own categories fill the
// pack when it has them; until then the words below do, and a word no
// product carries is not offered.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { ScenePhoto, hasMatch, searchHref, wideOf } from "../shared";
import { BigSearch, BlisterCard } from "./blister_pack.lazy";

const schema = z.object({
  /** A tall photo, calm at the top, where the question and the field stand. */
  image_url: urlString,
  /** The same scene in landscape, calm on the right. */
  image_wide_url: urlString.optional(),
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** Over the pack. */
  pack_heading_i18n: i18nStringOptional,
  /** Fill the pack with the store's categories when it has them. */
  use_categories: z.boolean(),
  items: z.array(z.object({ label_i18n: i18nStringSchema, search_word_i18n: i18nStringSchema })).max(9),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "/example-products/looks/t3_shelf/hero.webp",
  image_wide_url: "/example-products/looks/t3_shelf/hero-wide.webp",
  heading_i18n: { ar: "شنو تحتاج اليوم؟", en: "What do you need today?", ku: "ئەمڕۆ پێویستت بە چییە؟" },
  sub_i18n: { ar: "اكتب الاسم وتلكاه هسه", en: "Type its name and find it now", ku: "ناوەکەی بنووسە" },
  pack_heading_i18n: { ar: "أو اضغط على حاجتك", en: "Or press what you need", ku: "یان حەبێک دابگرە" },
  use_categories: true,
  items: [],
};

function BlisterPackRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const categories = props.use_categories
    ? ctx.categories
        .filter((c) => (ctx.category_product_ids?.[c.id]?.length ?? 0) > 0)
        .map((c) => ({ label: c.name, href: `/categories/${encodeURIComponent(c.slug ?? c.id)}` }))
    : [];
  const words = props.items.flatMap((it) => {
    const word = resolveI18n(it.search_word_i18n, locale).trim();
    return word && hasMatch(word, ctx) ? [{ label: resolveI18n(it.label_i18n, locale), href: searchHref(word) }] : [];
  });
  const all = categories.length >= 3 ? categories : words;
  // Full rows only: a blister pack has no empty wells.
  const needs = all.slice(0, all.length >= 6 ? 6 : all.length >= 3 ? 3 : 0);
  const heading = resolveI18n(props.heading_i18n, locale);
  const sub = resolveI18n(props.sub_i18n, locale);
  const packHeading = resolveI18n(props.pack_heading_i18n, locale);
  return (
    <section data-blister-pack="" className="bg-bk-surface text-bk-ink">
      <div className="relative isolate flex h-[30.5rem] overflow-hidden lg:h-[min(78svh,42rem)] lg:items-center">
        <ScenePhoto src={props.image_url} wide={wideOf(props.image_url, props.image_wide_url)} priority className="-z-10 object-bottom lg:object-[0%_70%]" />
        <div className={cn("mx-auto flex w-full max-w-[86rem] flex-col items-end px-5 pt-10 lg:px-14 lg:pb-24 lg:pt-0", rtl ? "text-right" : "text-left")}>
          <div className="w-full lg:w-[52%]">
            <h1 className="font-bk-display text-[2.7rem] font-bold leading-[1.2] tracking-[-0.015em] text-balance lg:text-[4.75rem]">{heading}</h1>
            {sub && <p className="mt-1.5 text-[1.05rem] lg:mt-3 lg:text-xl">{sub}</p>}
            <BigSearch locale={locale} rtl={rtl} />
          </div>
        </div>
      </div>
      {needs.length > 0 && (
        <div className="relative z-10 mx-auto -mt-8 max-w-[80rem] px-3 lg:-mt-24 lg:px-8">
          <BlisterCard heading={packHeading} label={packHeading || heading} needs={needs} rtl={rtl} />
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "blister_pack",
  category: "hero",
  name: { en: "Blister pack of needs", ar: "شريط الحبوب" },
  description: {
    en: "A question, a big search field and a blister pack: each pill is one of your categories. Pressing it opens its products.",
    ar: "سؤال وبحث كبير وشريط حبوب: كل حبة قسم من أقسام متجرك. يضغطها الزبون وتفتحله منتجاتها.",
  },
  thumbnail: "/sections/blister_pack.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BlisterPackRender,
};

registerSection(definition);
export default definition;
