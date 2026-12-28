// =====================================================================
// Section — shop_promises
// =====================================================================
// What the shop stands by, set as large type instead of small chips: how
// to pay, where it delivers, how to reach it. The words are the shop's
// own, each with an optional drawing; every look sets them its own way
// (`style`).
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { cn } from "../../helpers/utils";
import { Emblem, EMBLEMS } from "./emblems";
import { flow } from "./kit";
import { Paint } from "./paint";

const schema = z.object({
  /** "tiles" = one tile each; "lines" = tall ruled lines; "sign" = enamel
   *  plates side by side; "band" = a full-width colour band; "cells" = a framed
   *  grid. */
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
}

const DRAW: Record<Props["style"], Drawing> = {
  tiles: {
    section: "px-2 py-1.5 lg:px-4 lg:py-2",
    list: "mx-auto grid max-w-[92rem] grid-cols-2 gap-1.5 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-2",
    item: "flex min-h-[168px] flex-col items-start justify-between gap-5 rounded-[24px] bg-bk-surface-alt p-4 text-[20px] font-bold leading-[1.4] text-bk-ink first:col-span-2 first:flex-row-reverse first:items-end [&:last-child:nth-child(even)]:col-span-2 [&:last-child:nth-child(even)]:min-h-[132px] [&:last-child:nth-child(even)]:flex-row-reverse [&:last-child:nth-child(even)]:items-end first:min-h-[148px] first:bg-bk-primary first:text-[30px] first:text-bk-on-primary lg:min-h-[320px] lg:p-7 lg:text-[30px] lg:first:col-span-1 lg:first:flex-col lg:first:items-start lg:[&:last-child:nth-child(even)]:col-span-1 lg:[&:last-child:nth-child(even)]:flex-col lg:[&:last-child:nth-child(even)]:items-start lg:first:text-[34px]",
    emblem: "h-14 w-14 lg:h-24 lg:w-24",
    weight: 1.7,
  },
  lines: {
    section: "px-5 pb-6 pt-20 lg:px-10 lg:pb-16 lg:pt-32",
    list: "mx-auto max-w-[96rem] border-t border-bk-ink/25",
    item: "flex items-center justify-between gap-5 border-b border-bk-ink/25 py-4 text-[26px] font-bold leading-[1.45] text-bk-ink lg:py-6 lg:text-[60px]",
    emblem: "pr-glow h-11 w-11 text-bk-primary-text lg:h-20 lg:w-20",
    weight: 1.5,
  },
  sign: {
    section: "bg-bk-surface-alt px-4 pb-14 pt-10 lg:px-10 lg:pb-20 lg:pt-16",
    list: "mx-auto grid max-w-[84rem] grid-cols-2 gap-x-3 gap-y-9 lg:flex lg:justify-center lg:gap-8",
    item: "pr-plate relative flex flex-1 flex-col items-center justify-center gap-3 px-3 py-7 text-center text-[19px] font-bold leading-[1.45] text-bk-primary-text [&:last-child:nth-child(odd)]:col-span-2 lg:max-w-[300px] lg:gap-5 lg:px-6 lg:py-11 lg:text-[28px]",
    emblem: "h-16 w-16 text-bk-primary lg:h-24 lg:w-24",
    weight: 1.7,
  },
  band: {
    section: "mt-20 bg-bk-secondary text-bk-on-secondary lg:mt-32",
    list: "mx-auto max-w-[96rem] px-4 py-5 lg:grid lg:grid-cols-2 lg:gap-x-16 lg:px-10 lg:py-12",
    item: "flex flex-row-reverse items-center justify-between gap-4 border-b-[3px] border-current py-4 text-[25px] font-black leading-[1.35] last:border-0 lg:py-7 lg:text-[46px] lg:[&:nth-last-child(-n+2)]:border-0",
    emblem: "h-14 w-14 rounded-[12px] bg-bk-primary p-2.5 text-bk-on-primary shadow-[inset_0_0_0_2.5px_var(--bk-primary),inset_0_0_0_4px_currentColor] lg:h-24 lg:w-24 lg:rounded-[18px] lg:p-4",
    weight: 3,
  },
  cells: {
    section: "bg-bk-primary p-4 text-bk-on-primary lg:p-10",
    list: "mx-auto grid max-w-[96rem] grid-cols-2 gap-[3px] border-[3px] border-current bg-current lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none",
    item: "flex min-h-[176px] flex-col items-start justify-between gap-5 bg-bk-primary p-3.5 text-[21px] font-black leading-[1.45] text-bk-on-primary [&:last-child:nth-child(odd)]:col-span-2 lg:min-h-[320px] lg:p-6 lg:text-[32px] lg:[&:last-child:nth-child(odd)]:col-span-1",
    emblem: "h-14 w-14 lg:h-24 lg:w-24",
    weight: 3.2,
  },
};

/** The enamel plate with its two screws, and the light behind a line. */
const PARTS = `
.pr-plate{border-radius:28px;background:linear-gradient(168deg,color-mix(in srgb,var(--bk-surface) 60%,white) 0 42%,var(--bk-surface) 58%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 6px var(--bk-surface),inset 0 0 0 7.5px var(--bk-primary),0 3px 8px rgb(0 0 0/.16)}
.pr-plate:before,.pr-plate:after{content:"";position:absolute;top:18px;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--bk-ink) 25%,white),color-mix(in srgb,var(--bk-ink) 70%,white));left:18px}
.pr-plate:after{left:auto;right:18px}
.pr-glow{filter:drop-shadow(0 0 9px color-mix(in srgb,currentColor 70%,transparent))}
@supports (color:oklab(from currentColor l a b)){.pr-glow{filter:drop-shadow(0 0 9px oklab(from currentColor l a b/clamp(0,(l - .3)*3,.7)))}}
`;

function ShopPromises({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const lines = props.promises.map((p) => ({ icon: p.icon, label: resolveI18n(p.label_i18n, locale).trim() })).filter((l) => l.label);
  if (lines.length === 0) return null;
  const d = DRAW[props.style];
  return (
    <section className={cn(d.section, flow(locale))}>
      <Paint look="promises" css={PARTS} />
      <ul className={d.list}>
        {lines.map((l) => (
          <li key={l.label} className={cn("font-bk-display", d.item)}>
            {props.style === "lines" && <span className="min-w-0 text-balance">{l.label}</span>}
            {l.icon && <Emblem name={l.icon} weight={d.weight} className={cn("shrink-0", d.emblem)} />}
            {props.style !== "lines" && <span className={cn("min-w-0 text-balance lg:flex-none", props.style !== "sign" && "flex-1")}>{l.label}</span>}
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
  render: ShopPromises,
};

registerSection(definition);
export default definition;
