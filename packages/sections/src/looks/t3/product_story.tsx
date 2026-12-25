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
  lines: { list: "flex flex-col", item: "border-t border-bk-ink/12 py-4 last:border-b", title: "text-lg font-semibold" },
  plaques: { list: "grid grid-cols-2 gap-x-6", item: "border-t border-current/25 py-5", title: "font-bk-display text-xl font-semibold" },
  labels: { list: "grid grid-cols-2 gap-3", item: "rounded-2xl bg-bk-surface-alt p-4 lg:p-5", title: "text-lg font-semibold" },
  patches: {
    list: "grid grid-cols-2",
    item: "p-5 text-[#1f2b4d] lg:p-7",
    cycle: ["bg-[#f3dfa6]", "bg-[#c9d5bb]", "bg-[#f0cdc2]", "bg-[#bfd6ea]"],
    title: "font-bk-display text-xl font-bold",
  },
  blocks: {
    list: "grid grid-cols-2 gap-3",
    item: "rounded-3xl p-5 text-[#14204a]",
    cycle: ["bg-[#ffe08a]", "bg-[#bfe4fb]", "bg-[#ffc9de]", "bg-[#c6ebc4]"],
    title: "font-bk-display text-xl font-bold",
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
              {heading && <h2 className="mb-3 font-bk-display text-2xl font-semibold leading-snug lg:text-4xl">{heading}</h2>}
              <p className="max-w-[60ch] whitespace-pre-line text-pretty leading-[1.9] lg:text-lg">{text}</p>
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
