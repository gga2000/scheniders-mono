// =====================================================================
// Section — shop_promises
// =====================================================================
// What the shop stands by, set as large type instead of small chips: how
// to pay, where it delivers, how to reach it. The words are the shop's
// own, each with an optional drawing; every look sets them its own way
// (`style`). A line that promises a service is decided by the shop's
// settings (shownLabel): checking the order at the door only while that
// is switched on, the delivery time as the shop set it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { shownLabel } from "@scheniders/shared/service-promises";
import { i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { promiseSettingsOf } from "../../helpers/promise-settings";
import { readsRtl } from "../../helpers/reading";
import { cn } from "../../helpers/utils";
import { Emblem, EMBLEMS } from "./emblems";
import { flow } from "./kit";
import { Paint } from "./paint";

const schema = z.object({
  /** "tiles" = one tile each; "lines" = tall ruled lines; "sign" = enamel
   *  plates side by side; "band" = a full-width colour band; "cells" = a tape
   *  measure pulled across the page, one line to every ten marks. */
  style: z.enum(["tiles", "lines", "sign", "band", "cells"]),
  promises: z.array(z.object({ label_i18n: i18nStringSchema, icon: z.enum(EMBLEMS).optional() })).max(6),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  style: "lines",
  promises: [
    { label_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" }, icon: "cash" },
    { label_i18n: { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" }, icon: "map" },
  ],
};

interface Drawing {
  section: string;
  list: string;
  item: string;
  /** The drawing's box, and its line weight on the 48 grid. */
  emblem: string;
  weight: number;
  /** How the words share the line with the drawing: all the room beside it, and on a computer only their own where they stand under it. */
  words?: string;
}

const DRAW: Record<Props["style"], Drawing> = {
  tiles: {
    section: "px-2 py-1.5 lg:px-4 lg:py-2",
    list: "mx-auto grid max-w-[92rem] grid-cols-2 gap-1.5 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-2",
    item: "flex min-h-[168px] flex-col items-start justify-between gap-5 rounded-[24px] bg-bk-surface-alt p-4 text-[20px] font-bold leading-[1.4] text-bk-ink first:col-span-2 first:flex-row-reverse first:items-end [&:last-child:nth-child(even)]:col-span-2 [&:last-child:nth-child(even)]:min-h-[132px] [&:last-child:nth-child(even)]:flex-row-reverse [&:last-child:nth-child(even)]:items-end first:min-h-[148px] first:bg-bk-primary first:text-[30px] first:text-bk-on-primary lg:min-h-[320px] lg:p-7 lg:text-[30px] lg:first:col-span-1 lg:first:flex-col lg:first:items-start lg:[&:last-child:nth-child(even)]:col-span-1 lg:[&:last-child:nth-child(even)]:flex-col lg:[&:last-child:nth-child(even)]:items-start lg:first:text-[34px]",
    emblem: "h-14 w-14 lg:h-24 lg:w-24",
    weight: 1.7,
    words: "flex-1 lg:flex-none",
  },
  lines: {
    section: "px-4 pb-6 pt-20 lg:px-10 lg:pb-16 lg:pt-32",
    list: "mx-auto max-w-[96rem] border-t border-bk-ink/25",
    item: "flex items-center justify-between gap-5 border-b border-bk-ink/25 py-4 text-[26px] font-bold leading-[1.45] text-bk-ink lg:py-6 lg:text-[60px]",
    emblem: "pr-glow h-11 w-11 text-bk-primary-text lg:h-20 lg:w-20",
    weight: 1.5,
  },
  sign: {
    section: "bg-bk-surface-alt px-4 pb-14 pt-10 lg:px-10 lg:pb-20 lg:pt-16",
    list: "mx-auto grid max-w-[84rem] grid-cols-2 gap-3 lg:auto-cols-[minmax(0,300px)] lg:grid-flow-col lg:grid-cols-none lg:grid-rows-[auto_auto] lg:justify-center lg:gap-8",
    // Drawings side by side stand at one height, words too, however many lines each sign has.
    item: "pr-plate relative row-span-2 grid grid-rows-subgrid place-items-center content-center gap-3 px-3 py-7 text-center text-[19px] font-bold leading-[1.45] text-bk-primary-text [&:last-child:nth-child(odd)]:col-span-2 lg:gap-5 lg:px-6 lg:py-11 lg:text-[28px] lg:[&:last-child:nth-child(odd)]:col-span-1",
    emblem: "h-16 w-16 text-bk-primary lg:h-24 lg:w-24",
    weight: 1.7,
  },
  band: {
    section: "mt-20 bg-bk-secondary text-bk-on-secondary lg:mt-32",
    list: "mx-auto max-w-[96rem] px-4 py-5 lg:grid lg:grid-cols-2 lg:gap-x-16 lg:px-10 lg:py-12",
    item: "flex flex-row-reverse items-center justify-between gap-4 border-b-[3px] border-current py-4 text-[25px] font-black leading-[1.35] last:border-0 lg:py-7 lg:text-[46px] lg:[&:nth-last-child(-n+2)]:border-0",
    emblem: "h-14 w-14 rounded-[12px] bg-bk-primary p-2.5 text-bk-on-primary shadow-[inset_0_0_0_2.5px_var(--bk-primary),inset_0_0_0_4px_currentColor] lg:h-24 lg:w-24 lg:rounded-[18px] lg:p-4",
    weight: 3,
    words: "flex-1",
  },
  cells: {
    section: "bg-bk-primary text-bk-on-primary",
    list: "pr-tape lg:grid lg:auto-cols-fr lg:grid-flow-col",
    item: "pr-ten relative flex min-h-[136px] flex-row-reverse items-center justify-between gap-4 py-7 pe-4 ps-[58px] text-[28px] font-black leading-[1.4] lg:min-h-[340px] lg:flex-col lg:items-start lg:pb-11 lg:pe-6 lg:ps-10 lg:pt-24 lg:text-[34px]",
    emblem: "h-14 w-14 lg:h-24 lg:w-24",
    weight: 3.2,
    words: "flex-1 lg:flex-none",
  },
};

/** The enamel plate with its two screws, and the light behind a line. */
const PARTS = `
.pr-plate{border-radius:28px;background:linear-gradient(168deg,color-mix(in srgb,var(--bk-surface) 60%,white) 0 42%,var(--bk-surface) 58%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 6px var(--bk-surface),inset 0 0 0 7.5px var(--bk-primary),0 3px 8px rgb(0 0 0/.16)}
.pr-plate:before,.pr-plate:after{content:"";position:absolute;top:18px;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--bk-ink) 25%,white),color-mix(in srgb,var(--bk-ink) 70%,white));left:18px}
.pr-plate:after{left:auto;right:18px}
.pr-glow{filter:drop-shadow(0 0 9px color-mix(in srgb,currentColor 70%,transparent))}
@supports (color:oklab(from currentColor l a b)){.pr-glow{filter:drop-shadow(0 0 9px oklab(from currentColor l a b/clamp(0,(l - .3)*3,.7)))}}
/* The tape runs down a phone and across a computer: ten marks a line, the long one at its end, with the number before it. The blade is bent a little, so its middle takes the light. */
.pr-tape{position:relative;padding-top:18px;background:linear-gradient(90deg,rgb(0 0 0/.09),transparent 10%,rgb(255 255 255/.17) 36%,transparent 66%,rgb(0 0 0/.08))}
.pr-tape::before{content:"";position:absolute;inset:0 0 auto;height:18px;background:linear-gradient(#6c747a,#f1f3f5 24%,#cdd2d6 50%,#8d959b 88%,#545b60);box-shadow:0 2px 4px rgb(0 0 0/.3)}
.pr-ten::before,.pr-ten::after{content:"";position:absolute;pointer-events:none}
.pr-ten::before{inset-block:0;inset-inline-start:0;width:30px;background:repeating-linear-gradient(0deg,currentColor 0 2px,transparent 2px 10%) var(--from) 0/17px 100% no-repeat,linear-gradient(currentColor,currentColor) var(--from) 50%/28px 2px no-repeat}
.pr-ten::after{inset-inline:0;bottom:0;height:3px;background:currentColor}
.pr-ten>b{position:absolute;inset-inline-start:26px;bottom:7px;font-size:17px;line-height:1}
@media (min-width:1024px){
.pr-tape{padding:0;padding-inline-start:20px;background:linear-gradient(rgb(0 0 0/.08),transparent 10%,rgb(255 255 255/.17) 36%,transparent 66%,rgb(0 0 0/.08))}
.pr-tape::before{inset:0;inset-inline-end:auto;width:20px;height:auto;background:linear-gradient(90deg,#6c747a,#f1f3f5 24%,#cdd2d6 50%,#8d959b 88%,#545b60);box-shadow:0 0 5px rgb(0 0 0/.34)}
.pr-ten::before{inset:0 0 auto;width:auto;height:46px;background:repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 10%) 0 0/100% 27px no-repeat,linear-gradient(currentColor,currentColor) 50% 0/2px 46px no-repeat}
.pr-ten::after{inset-block:0;inset-inline:auto 0;width:3px;height:auto}
.pr-ten>b{inset-inline:auto 14px;top:36px;bottom:auto;font-size:28px}
}
`;

function ShopPromises({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const settings = promiseSettingsOf(ctx.tenant);
  const lines = props.promises.flatMap(({ icon, label_i18n }, i) => {
    const shown = shownLabel(resolveI18n(label_i18n, locale), settings, locale);
    // Words the store writes from its settings are not the merchant's to type over.
    return shown ? [{ icon, label: shown.text.trim(), field: shown.own ? `promises[${i}].label_i18n` : undefined }] : [];
  });
  if (lines.length === 0) return null;
  const d = DRAW[props.style];
  return (
    <section className={cn(d.section, flow(locale))}>
      <Paint look="promises" css={PARTS} />
      <ul className={cn(d.list, readsRtl(locale) ? "[--from:100%]" : "[--from:0%]")}>
        {lines.map((l, i) => (
          <li key={l.label} className={cn("font-bk-display", d.item)}>
            {props.style === "cells" && <b aria-hidden="true">{(i + 1) * 10}</b>}
            {props.style === "lines" && (
              <span data-i18n-field={l.field} className="min-w-0 text-balance">
                {l.label}
              </span>
            )}
            {l.icon && <Emblem name={l.icon} weight={d.weight} className={cn("shrink-0", d.emblem)} />}
            {props.style !== "lines" && (
              <span data-i18n-field={l.field} className={cn("min-w-0 text-balance", d.words, props.style === "sign" && !l.icon && "row-span-full")}>
                {l.label}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "shop_promises",
  category: "trust",
  name: { en: "What we stand by", ar: "وعود المتجر" },
  description: {
    en: "Your payment, delivery and contact lines in large type with a drawing each, set five ways.",
    ar: "سطور الدفع والتوصيل والتواصل بخط كبير ويا كل سطر رسمة، بخمس أشكال.",
  },
  showsWhen: { en: "Needs at least one line with words in it.", ar: "يحتاج سطر واحد مكتوب عالأقل." },
  thumbnail: "/sections/shop_promises.svg",
  valid_on: ["home", "product", "category", "cart", "about"],
  schema,
  defaultProps,
  promiseFields: { "promises[].label_i18n": { kind: "label" } },
  render: ShopPromises,
};

registerSection(definition);
export default definition;
