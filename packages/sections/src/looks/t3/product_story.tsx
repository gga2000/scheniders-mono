// =====================================================================
// Section — product_story
// =====================================================================
// The product page after the buy button: the merchant's own description
// set large enough to read, the product's highlights beside it, and its
// second photo full size. Prints only what the product has; with nothing
// written it renders nothing.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { FillPhoto } from "./shared";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** How the highlights are drawn. */
  highlight_style: z.enum(["lines", "plaques", "labels", "patches", "blocks"]),
  /** Show the product's second photo under its words. */
  show_second_photo: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "عن المنتج", en: "About the product", ku: "دەربارەی بەرهەم" },
  highlight_style: "lines",
  show_second_photo: true,
};

/** Each style's list and item. Colours cycle where the look has several. */
const STYLE: Record<Props["highlight_style"], { list: string; item: string; cycle?: string[]; title: string }> = {
  lines: { list: "flex flex-col", item: "border-t border-current/15 py-5 last:border-b", title: "font-bk-display text-2xl font-medium" },
  plaques: { list: "grid grid-cols-2 gap-px bg-current/20", item: "bg-bk-surface px-4 py-6", title: "font-bk-display text-xl" },
  labels: {
    list: "grid grid-cols-2 gap-2",
    item: "rounded-bk-card p-4 text-bk-ink",
    cycle: ["bg-[#fbe27a]", "bg-[#a9dcc4]", "bg-[#a8cff0]", "bg-[#f9b3a2]"],
    title: "text-lg font-bold",
  },
  patches: {
    list: "grid grid-cols-2",
    item: "relative p-6 outline-2 -outline-offset-8 outline-dashed outline-current/40",
    cycle: ["bg-[#f1d58a] text-[#1f2b4d]", "bg-[#b9c9a8] text-[#1f2b4d]", "bg-[#eec2b5] text-[#1f2b4d]", "bg-[#a9c4dd] text-[#1f2b4d]"],
    title: "font-bk-display text-xl font-bold",
  },
  blocks: {
    list: "grid grid-cols-2 gap-3",
    item: "rounded-2xl p-4",
    cycle: [
      "bg-[#1656c4] text-[#fffaf0] shadow-[0_6px_0_#0e3c8d]",
      "bg-[#e8382b] text-[#fffaf0] shadow-[0_6px_0_#a8231a]",
      "bg-[#2e9e53] text-[#fffaf0] shadow-[0_6px_0_#1d6f39]",
      "bg-[#ff8fc0] text-[#0f1e4a] shadow-[0_6px_0_#cf5f91]",
    ],
    title: "font-bk-display text-xl font-extrabold",
  },
};

function ProductStoryRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const p = ctx.product;
  if (!p) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const text = p.description?.trim() ?? "";
  const cards = (p.feature_cards ?? []).filter((c) => c.title.trim());
  const photo = props.show_second_photo ? (p.gallery_urls ?? []).find((u) => u && u !== p.image_url) : undefined;
  if (!text && cards.length === 0 && !photo) return null;
  const s = STYLE[props.highlight_style];
  const heading = p.description_title?.trim() || resolveI18n(props.heading_i18n, locale);
  return (
    <section data-product-story={props.highlight_style} className={cn("text-bk-ink", rtl ? "text-right" : "text-left")}>
      <div className={cn("mx-auto max-w-6xl px-5 py-10 lg:grid lg:items-start lg:gap-14 lg:px-8 lg:py-16", photo && "lg:grid-cols-2", rtl && "[direction:rtl]")}>
        <div className="flex flex-col gap-8">
          {text && (
            <div>
              {heading && <h2 className="mb-3 font-bk-display text-[1.9rem] font-bold leading-snug lg:text-4xl">{heading}</h2>}
              <p className="max-w-[60ch] whitespace-pre-line text-pretty text-lg leading-[1.85]">{text}</p>
            </div>
          )}
          {cards.length > 0 && (
            <ul className={s.list}>
              {cards.map((c, i) => (
                <li key={`${c.title}-${i}`} className={cn(s.item, s.cycle?.[i % s.cycle.length], cards.length % 2 === 1 && i === cards.length - 1 && s.list.includes("grid-cols-2") && "col-span-2")}>
                  <p className={cn("leading-snug", s.title)}>{c.title}</p>
                  {c.body && <p className="mt-1 text-sm leading-relaxed opacity-80">{c.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        {photo && (
          <div className="relative mt-8 aspect-[4/5] overflow-hidden rounded-bk-card lg:mt-0">
            <FillPhoto src={photo} alt={p.name} sizes="(min-width:1024px) 540px, 100vw" />
          </div>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "product_story",
  category: "products",
  name: { en: "Product story", ar: "حچاية المنتج" },
  description: {
    en: "The product's own description set large, its highlights, and its second photo. Shows only what the product has.",
    ar: "وصف المنتج بخط مريح، مزاياه، وصورته الثانية. يبين بس اللي مكتوب بالمنتج.",
  },
  thumbnail: "/sections/product_story.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: ProductStoryRender,
};

registerSection(definition);
export default definition;
