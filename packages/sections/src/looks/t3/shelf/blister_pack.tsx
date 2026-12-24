// =====================================================================
// Section — blister_pack
// =====================================================================
// The pharmacy counter: one question, one search field, and a blister pack
// whose pills are the shop's needs. A pill sinks into the foil under the
// finger and opens its products. The store's own categories fill the pack
// when it has them; until then the words below do, and a word no product
// carries is not offered.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { hasMatch, searchHref } from "../shared";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** Fill the pack with the store's categories when it has them. */
  use_categories: z.boolean(),
  items: z.array(z.object({ label_i18n: i18nStringSchema, search_word_i18n: i18nStringSchema })).max(9),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شنو تحتاج اليوم؟", en: "What do you need today?", ku: "ئەمڕۆ پێویستت بە چییە؟" },
  sub_i18n: { ar: "اضغط على الحبة وشوف منتجاتها", en: "Press a pill to see its products", ku: "حەبێک دابگرە" },
  use_categories: true,
  items: [],
};

/** Shape and colours of each pill, in the order the pack is filled. */
const PILLS: { shape: "capsule" | "round" | "oval"; a: string; b: string }[] = [
  { shape: "capsule", a: "#f7c815", b: "#fff7d6" },
  { shape: "round", a: "#ee6147", b: "#ee6147" },
  { shape: "capsule", a: "#2f8fdc", b: "#e6f3ff" },
  { shape: "oval", a: "#5fbf95", b: "#5fbf95" },
  { shape: "capsule", a: "#ee6147", b: "#ffeae5" },
  { shape: "round", a: "#f7c815", b: "#f7c815" },
  { shape: "capsule", a: "#2c9a6c", b: "#e2f6ec" },
  { shape: "oval", a: "#2f8fdc", b: "#2f8fdc" },
  { shape: "round", a: "#f58a1f", b: "#f58a1f" },
];

const CSS = `
.blister{background:linear-gradient(135deg,#eef3f3,#d3dddd 30%,#f4f8f8 52%,#cfdada 74%,#e9f0f0);box-shadow:0 1px 0 #f9fcfc inset,0 24px 50px -22px rgb(8 57 44/.45)}
.pill-well{border-radius:999px;background:radial-gradient(120% 120% at 30% 18%,rgb(255 255 255/.95),rgb(255 255 255/.25) 40%,rgb(20 60 60/.12) 80%);box-shadow:0 2px 3px rgb(20 60 60/.28),0 0 0 1px rgb(255 255 255/.7) inset,0 -6px 10px rgb(20 60 60/.14) inset;transition:box-shadow 160ms ease}
.pill{transition:scale 160ms ease,translate 160ms ease,filter 160ms ease;box-shadow:0 5px 8px rgb(20 40 40/.3),0 -7px 9px rgb(0 0 0/.14) inset,0 6px 8px rgb(255 255 255/.55) inset}
.pill-cell:is(:active,:focus-visible) .pill{scale:.9;translate:0 3px;filter:brightness(.94)}
.pill-cell:active .pill-well{box-shadow:0 1px 1px rgb(20 60 60/.2),0 8px 12px rgb(20 60 60/.32) inset}
@media (hover:hover){.pill-cell:hover .pill{scale:1.06;translate:0 -2px}}
@media (prefers-reduced-motion:reduce){.pill,.pill-well{transition:none}}
`;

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
  const cells = all.slice(0, all.length >= 9 ? 9 : all.length >= 6 ? 6 : 3);
  const sub = resolveI18n(props.sub_i18n, locale);
  return (
    <section className={cn("overflow-hidden bg-bk-surface text-bk-ink", rtl ? "text-right" : "text-left")}>
      <style href="bk-blister-pack" precedence="bk-sections">{CSS}</style>
      <div className={cn("mx-auto max-w-6xl px-5 pb-12 pt-8 lg:grid lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-16 lg:px-8 lg:py-20", rtl && "lg:[direction:rtl]")}>
        <div className="pb-7 lg:pb-0">
          <h1 className="font-bk-display text-[clamp(2.9rem,14.5vw,5.5rem)] font-bold leading-[1.12] tracking-tight text-balance">{resolveI18n(props.heading_i18n, locale)}</h1>
          {sub && cells.length >= 3 && (
            <p className="mt-3 text-lg text-bk-ink-soft">{sub}</p>
          )}
        </div>
        {cells.length >= 3 && (
          <nav aria-label={resolveI18n(props.heading_i18n, locale)} className="blister rounded-[1.75rem] p-2 lg:-rotate-2 lg:p-4">
            <ul className={cn("grid grid-cols-3", rtl && "[direction:rtl]")}>
              {cells.map((c, i) => {
                const pill = PILLS[i % PILLS.length];
                return (
                  <li key={c.href} className={cn("border-dashed border-[#0b5a45]/20", i % 3 !== 2 && "border-e", i < cells.length - 3 && "border-b")}>
                    <StoreLink href={c.href} className="pill-cell flex h-full flex-col items-center gap-2.5 px-1 pb-3.5 pt-5 text-center outline-none lg:gap-4 lg:pb-6 lg:pt-9">
                      <span aria-hidden="true" className="pill-well flex h-[4.6rem] w-[4.6rem] items-center justify-center lg:h-28 lg:w-28">
                        <span
                          className={cn(
                            "pill block",
                            pill.shape === "capsule" && "h-14 w-[1.7rem] rotate-[28deg] rounded-full lg:h-[5.4rem] lg:w-[2.6rem]",
                            pill.shape === "round" && "h-12 w-12 rounded-full lg:h-[4.6rem] lg:w-[4.6rem]",
                            pill.shape === "oval" && "h-[3.3rem] w-9 -rotate-[24deg] rounded-[50%] lg:h-20 lg:w-14",
                          )}
                          style={{ background: pill.shape === "capsule" ? `linear-gradient(${pill.a} 50%,${pill.b} 50%)` : pill.a }}
                        />
                      </span>
                      <span className="text-[0.95rem] font-semibold leading-tight text-[#0e2a22] lg:text-lg">{c.label}</span>
                    </StoreLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "blister_pack",
  category: "hero",
  name: { en: "Blister pack of needs", ar: "شريط الحبوب" },
  description: {
    en: "A question and a blister pack: each pill is one of your categories. Pressing it opens its products.",
    ar: "سؤال وشريط حبوب: كل حبة قسم من أقسام متجرك. يضغطها الزبون وتفتحله منتجاتها.",
  },
  thumbnail: "/sections/blister_pack.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: BlisterPackRender,
};

registerSection(definition);
export default definition;
