// =====================================================================
// Section — box_stack (the Boxes opening)
// =====================================================================
// A tower of shoe boxes, one per product, each end carrying its label: the
// name, the price and the sizes, a sold size struck through. A tap pulls a
// box out and stands the piece on it, large, over its full label; the rest
// settle. The first piece is out on arrival, so a real product is on screen
// at once. A photo with its own background keeps a plate behind it.
//
// Boxes hold the merchant's chosen products, else the store's first ones,
// sold-out pieces last. It is native <details>: it works without
// JavaScript, and nothing here is drawn as an image.
// =====================================================================

import type { CSSProperties } from "react";
import Image from "next/image";
import { z } from "zod";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { isOptimizableImageHost } from "../../../helpers/image";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { souqString } from "../../../helpers/souq-strings";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { ColourChips, labelFacts, Price, SizeRow, type BoxTone, type LabelFacts } from "./box-parts";
import { BOX_STACK_CSS } from "./box_stack.css";
import { StackKeeper } from "./box_stack.lazy";
import { boxString } from "./strings";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  hint_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringOptional,
  /** The pieces in the boxes, top first. Empty = the store's first products. */
  manual_product_ids: z.array(z.string()),
  /** How many boxes stand in the tower. */
  limit: z.number().int().min(2).max(12),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "افتح العلبة", en: "Open the box", ku: "سندوقەکە بکەرەوە" },
  hint_i18n: {
    ar: "اضغط على أي علبة وشوف شنو بيها.",
    en: "Tap any box to see what is inside.",
    ku: "دەست لە هەر سندوقێک بدە و ببینە چی تێدایە.",
  },
  cta_label_i18n: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  manual_product_ids: [],
  limit: 5,
};

/** How each box of the tower stands: its colour, its push left or right (px),
 *  and how much of which side face shows. Twelve, then it repeats. */
const POSES: readonly { tone: BoxTone; dx: number; sw: number; side: "left" | "right" }[] = [
  { tone: "blue", dx: -4, sw: 16, side: "left" },
  { tone: "dark", dx: 8, sw: 22, side: "left" },
  { tone: "blue", dx: -9, sw: 12, side: "right" },
  { tone: "dark", dx: 3, sw: 26, side: "left" },
  { tone: "blue", dx: -6, sw: 14, side: "right" },
  { tone: "dark", dx: 10, sw: 20, side: "right" },
  { tone: "dark", dx: -2, sw: 18, side: "left" },
  { tone: "blue", dx: 6, sw: 24, side: "left" },
  { tone: "blue", dx: -8, sw: 12, side: "right" },
  { tone: "dark", dx: 9, sw: 16, side: "left" },
  { tone: "blue", dx: -3, sw: 22, side: "right" },
  { tone: "dark", dx: 4, sw: 14, side: "left" },
];

function pickBoxes(props: Props, ctx: SectionRenderContext): Product[] {
  const chosen = pickedProducts(props.manual_product_ids, ctx);
  const pool = (chosen.length > 0 ? chosen : ctx.products).filter((p) => p.image_url);
  const has = (p: Product) => editorialUnitsLeft(p) > 0;
  return [...pool.filter(has), ...pool.filter((p) => !has(p))].slice(0, props.limit);
}

/** The end label's second line: sizes, else colours, else nothing. */
function EndLine({ f, locale }: { f: LabelFacts; locale: LocaleCode }) {
  if (f.soldOut) return <span className="bx-row text-[12.5px] font-bold text-bk-danger">{souqString("sold_out", locale)}</span>;
  if (f.sizes.length > 0) return <SizeRow sizes={f.sizes} className="bx-row gap-x-2 text-[14px] font-semibold leading-[1.3]" />;
  if (f.colours.length === 0) return null;
  return (
    <span className="bx-row flex min-w-0 items-center gap-2 text-[12.5px] font-medium">
      <ColourChips colours={f.colours} />
      <span className="truncate">{f.colours.map((c) => c.label).join(locale === "en" ? ", " : "، ")}</span>
    </span>
  );
}

function OpenedBox({ product, f, cta, first, locale }: { product: Product; f: LabelFacts; cta: string; first: boolean; locale: LocaleCode }) {
  const image = product.image_url ?? "";
  return (
    <div className="bx-open">
      {/* The photo opens the piece too; the button below names the same link. */}
      <StoreLink href={f.href} className="bx-in" tabIndex={-1} aria-hidden="true">
        <span className="bx-photo" data-cut={isCutOut(image) || undefined}>
          <Image
            src={image}
            alt=""
            fill
            priority={first}
            sizes="(max-width: 1023px) 100vw, (max-width: 1599px) 740px, 46vw"
            unoptimized={!isOptimizableImageHost(image)}
            className={cn(isCutOut(image) ? "object-contain object-bottom" : "object-cover", f.soldOut && "opacity-60 grayscale")}
          />
        </span>
      </StoreLink>
      <div className="bx-front">
        <div className="bx-tag">
          <div className="bx-top">
            <h2 data-i18n-field>{f.name}</h2>
            <Price facts={f} className="bx-price" />
          </div>
          {f.soldOut ? (
            <p className="mt-2 text-[15px] font-bold text-bk-danger">{souqString("sold_out", locale)}</p>
          ) : f.sizes.length > 0 ? (
            <StoreLink href={f.href} className="bx-ruler" aria-label={`${boxString("sizes", locale)}: ${f.sizes.filter((s) => s.available).map((s) => s.label).join(" ")}`}>
              <SizeRow sizes={f.sizes} />
            </StoreLink>
          ) : null}
          {!f.soldOut && f.colours.length > 0 && (
            <div className={cn("bx-colours", f.sizes.length === 0 && "bx-ruler")}>
              {f.colours.slice(0, 5).map((c) => (
                <span key={c.label} className={c.available ? undefined : "text-bk-ink-soft line-through"}>
                  <i style={{ backgroundColor: c.hex }} />
                  {c.label}
                </span>
              ))}
            </div>
          )}
          <StoreLink href={f.href} className="bx-cta">
            {cta}
            <MaterialIcon name={readsRtl(locale) ? "arrow_back" : "arrow_forward"} className="text-xl" />
          </StoreLink>
        </div>
      </div>
    </div>
  );
}

function BoxStackRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const boxes = pickBoxes(props, ctx);
  if (boxes.length === 0) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const hint = resolveI18n(props.hint_i18n, locale);
  const cta = resolveI18n(props.cta_label_i18n, locale) || resolveI18n(defaultProps.cta_label_i18n, locale);
  // The tower stands on the reading side and its boxes come out toward the
  // middle of the page.
  const way = rtl ? -1 : 1;
  return (
    <section
      data-box-stack
      data-count={boxes.length <= 3 ? "few" : boxes.length > 9 ? "many" : undefined}
      className={cn("bxs font-bk-body", rtl && "bxs-rtl")}
      style={{ "--out": `${way * 30}px`, "--pull": `${way * 6}px` } as CSSProperties}
    >
      <style href="bk-box-stack" precedence="bk-sections">
        {BOX_STACK_CSS}
      </style>
      <div className="bxs-in">
        <div className="bxs-head">
          {heading && <h1 data-i18n-field="heading_i18n">{heading}</h1>}
          {hint && (
            <p data-i18n-field="hint_i18n" className="bxs-hint">
              {hint}
            </p>
          )}
        </div>
        <StackKeeper className="bxs-list">
          {boxes.map((product, i) => {
            const pose = POSES[i % POSES.length];
            const f = labelFacts(product, locale);
            return (
              <details
                key={product.id}
                className="bx"
                name="box-stack"
                open={i === 0}
                data-tone={pose.tone}
                style={{ "--dx": `${pose.dx}px`, "--sw": `${pose.sw}px`, "--side": pose.side } as CSSProperties}
              >
                <summary className="bx-end">
                  <span className="bx-lid" />
                  <span className="bx-body" data-side={pose.side}>
                    <span className="bx-label">
                      <span className="bx-name" data-i18n-field>
                        {f.name}
                      </span>
                      <Price facts={f} className="bx-cost text-[18px] leading-none" />
                      <EndLine f={f} locale={locale} />
                    </span>
                    {/* The finger hole a shoe box is pulled out by. */}
                    <span className="bx-hole" />
                  </span>
                </summary>
                <OpenedBox product={product} f={f} cta={cta} first={i === 0} locale={locale} />
              </details>
            );
          })}
        </StackKeeper>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "box_stack",
  category: "hero",
  name: { en: "Tower of boxes", ar: "برج العلب" },
  description: {
    en: "A tower of shoe boxes with a label on each: tap one and it opens on the piece, its sizes and a button.",
    ar: "برج علب وعلى كل علبة ملصقها: اضغط وحدة وتنفتح على القطعة ومقاساتها وزر يوديك إلها.",
  },
  thumbnail: "/sections/box_stack.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("manual_product_ids"),
  render: BoxStackRender,
};

registerSection(definition);
export default definition;
