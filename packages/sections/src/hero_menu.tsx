// =====================================================================
// Section — hero_menu
// =====================================================================
// The Menu template's opening: one tall photo of the food that fades into
// the page at the top, a big headline whose words rise in one by one, a
// short line, and a glass button that jumps down the page (to the box
// builder, or the menu). Built for sweets shops, bakeries and home
// kitchens whose first screen should look like the food.
//
// Real only: the photo is the merchant's own; until they add one, the
// first of their products that has a photo stands in, and with neither
// the hero is drawn on the page colour alone. The words are the
// merchant's to edit; the template's defaults claim nothing about the
// store (no "fresh today", no delivery promise).
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl, wordsRunRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

const schema = z.object({
  title_i18n: i18nStringSchema,
  /** The words of the title drawn in the action colour, e.g. «بدقيقة». */
  highlight_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** Where the button goes: "#box-builder", "#menu" or a page path. */
  cta_href: z.string(),
  image_url: z.string().describe("image").optional(),
  /** Until the merchant adds a photo, use their first product photo. */
  products_fallback: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  title_i18n: { ar: "اطلب من المنيو بدقيقة", en: "Order from the menu in a minute", ku: "لە مێنیوەکە بە خولەکێک داوا بکە" },
  highlight_i18n: { ar: "بدقيقة", en: "in a minute", ku: "بە خولەکێک" },
  sub_i18n: {
    ar: "كل الأصناف بصفحة وحدة، تضيفها بضغطة، والدفع عند الاستلام.",
    en: "Everything on one page, added in one tap, and you pay on delivery.",
    ku: "هەموو شتێک لە یەک پەڕەدا، بە یەک کرتە زیاد دەکرێت، پارەدان لە کاتی وەرگرتن.",
  },
  cta_label_i18n: { ar: "شوف المنيو", en: "See the menu", ku: "مێنیو ببینە" },
  cta_href: "#menu",
  image_url: undefined,
  products_fallback: true,
};

const CSS = `
@keyframes bk-menu-rise{from{opacity:0;transform:translateY(30px) rotate(3deg)}to{opacity:1;transform:none}}
@keyframes bk-menu-zoom{from{transform:scale(1.16) rotate(2deg)}to{transform:none}}
[data-hero-menu] span[data-rise]{display:inline-block;unicode-bidi:plaintext}
[data-hero-menu] [data-rise]{opacity:0;animation:bk-menu-rise .9s cubic-bezier(.22,.9,.24,1) forwards;animation-delay:calc(var(--i,0) * 90ms + 200ms)}
[data-hero-menu] [data-zoom]{animation:bk-menu-zoom 14s ease-out both}
@media (prefers-reduced-motion:reduce){[data-hero-menu] [data-rise]{opacity:1;animation:none}[data-hero-menu] [data-zoom]{animation:none}}
`;

function heroImage(props: Props, ctx: SectionRenderContext): string | null {
  const own = props.image_url?.trim();
  if (own) return own;
  if (!props.products_fallback) return null;
  const p = ctx.products.find((x) => !x.is_archived && x.is_visible !== false && x.image_url);
  return p?.image_url ?? null;
}

/** The title as words, the highlighted run marked, each word its own rise. */
function titleWords(title: string, highlight: string): Array<{ word: string; on: boolean }> {
  const words = title.split(/\s+/).filter(Boolean);
  const mark = new Set(highlight.split(/\s+/).filter(Boolean));
  return words.map((word) => ({ word, on: mark.has(word) }));
}

// Across the photo on a phone; a button's width in the middle on a wide
// screen (left and right at 0 with auto margins, since the rise animation
// owns the transform).
const BUTTON_CLS =
  "absolute inset-x-[18px] bottom-[22px] flex h-[58px] items-center justify-between rounded-full bg-bk-surface/75 font-bk-display text-lg font-bold text-bk-ink shadow-bk-card backdrop-blur-xl md:inset-x-0 md:mx-auto md:w-full md:max-w-md";

/** A jump down the page stays a plain anchor; a page path goes through the store's base. */
function HeroButton({ href, label, delay, rtl }: { href: string; label: string; delay: number; rtl: boolean }) {
  // LTR document in every locale: the label sits on the reading side and the
  // arrow points the reading way by class, never by `dir`.
  const cls = cn(BUTTON_CLS, rtl ? "flex-row-reverse pl-2 pr-[22px]" : "pl-[22px] pr-2", PRESSABLE);
  const inner = (
    <>
      <span data-i18n-field="cta_label_i18n">{label}</span>
      <span className="grid size-[42px] place-items-center rounded-full bg-bk-primary text-bk-on-primary">
        <MaterialIcon
          name={href.startsWith("#") ? "arrow_downward" : "arrow_back"}
          className={cn("text-xl", !rtl && !href.startsWith("#") && "rotate-180")}
        />
      </span>
    </>
  );
  const style = { "--i": delay } as CSSProperties;
  return href.startsWith("#") ? (
    <a href={href} data-rise style={style} className={cls}>
      {inner}
    </a>
  ) : (
    <StoreLink href={href} data-rise style={style} className={cls}>
      {inner}
    </StoreLink>
  );
}

function HeroMenuRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const title = resolveI18n(props.title_i18n, locale);
  const words = titleWords(title, resolveI18n(props.highlight_i18n, locale));
  const sub = resolveI18n(props.sub_i18n, locale);
  const cta = resolveI18n(props.cta_label_i18n, locale);
  const image = heroImage(props, ctx);
  const n = words.length;

  return (
    <section
      data-hero-menu
      className={cn("relative isolate overflow-hidden rounded-b-[2.5rem] bg-bk-surface-alt", !image && "pb-28")}
      // Tall only when there is food to show; without a photo the words and
      // the button are the whole hero.
      style={image ? { minHeight: "min(560px, 74svh)", height: "min(640px, 74svh)" } : undefined}
    >
      <style href="bk-hero-menu" precedence="bk-sections">
        {CSS}
      </style>
      {image && (
        <span data-zoom className="absolute inset-0 -z-10 block">
          <Image
            src={image}
            alt=""
            fill
            priority
            // The photo runs the full width of the page at every size.
            sizes="100vw"
            unoptimized={!isOptimizableImageHost(image)}
            className="object-cover object-bottom"
          />
        </span>
      )}
      {/* The page colour runs down over the top of the photo, so the words
          sit on the page and never on the food. */}
      <span
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(180deg, var(--bk-surface) 0, color-mix(in srgb, var(--bk-surface) 80%, transparent) 26%, transparent 48%)",
        }}
      />
      <div className="mx-auto max-w-3xl px-[22px] pt-24">
        {/* The document is LTR in every locale. Each word rises on its own,
            so the headline is a wrapping row of words that flips with a
            class for Arabic: inline-block words are bidi-neutral and would
            otherwise fall back to left-to-right order. */}
        {/* Centred on a wide screen, over the button in the middle. */}
        <h1
          className={cn(
            "flex flex-wrap gap-x-[0.27em] font-bk-display text-[42px] font-black leading-[1.3] text-bk-ink md:justify-center md:text-[54px]",
            wordsRunRtl(title, locale) && "flex-row-reverse",
          )}
        >
          {words.map((w, i) => (
            <span key={i} data-rise style={{ "--i": i } as CSSProperties} className={cn(w.on && "text-bk-primary-display")}>
              {w.word}
            </span>
          ))}
        </h1>
        {sub && (
          <p data-rise style={{ "--i": n + 1 } as CSSProperties} className="mt-2 max-w-md font-bk-body text-[15px] font-medium leading-[1.7] text-bk-ink md:mx-auto md:text-center md:text-base">
            {sub}
          </p>
        )}
      </div>
      {cta && props.cta_href && <HeroButton href={props.cta_href} label={cta} delay={n + 3} rtl={readsRtl(locale)} />}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "hero_menu",
  category: "hero",
  name: { en: "Menu hero", ar: "واجهة المنيو" },
  description: {
    en: "A tall photo of your food that fades into the page, a big headline and a button down to the menu.",
    ar: "صورة طويلة لأكلك تذوب بالصفحة، عنوان كبير، وزر ينزل للمنيو.",
  },
  thumbnail: "/sections/hero_menu.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: HeroMenuRender,
};

registerSection(definition);
export default definition;
