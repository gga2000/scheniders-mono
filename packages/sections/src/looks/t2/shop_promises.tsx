// =====================================================================
// Section — shop_promises
// =====================================================================
// What the shop stands by, set as large type instead of small chips: how
// to pay, where it delivers, how to reach it. The words are the shop's
// own; each look draws them its own way (`style`).
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { cn } from "../../helpers/utils";
import { flow } from "./kit";

const schema = z.object({
  /** "tiles" = one tile each; "lines" = tall ruled lines; "sign" = centred
   *  shop lettering; "band" = a full-width colour band; "cells" = a framed
   *  grid. */
  style: z.enum(["tiles", "lines", "sign", "band", "cells"]),
  promises: z.array(z.object({ label_i18n: i18nStringSchema })).max(6),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  style: "lines",
  promises: [
    { label_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" } },
    { label_i18n: { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" } },
  ],
};

interface Drawing {
  section: string;
  list: string;
  item: string;
}

const DRAW: Record<Props["style"], Drawing> = {
  tiles: {
    section: "px-2 py-1.5 lg:px-4 lg:py-2",
    list: "mx-auto grid max-w-[92rem] grid-cols-2 gap-1.5 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-2",
    item: "flex min-h-[132px] items-end rounded-[24px] bg-bk-surface-alt p-4 text-[21px] font-bold leading-[1.4] text-bk-ink first:col-span-2 [&:last-child:nth-child(even)]:col-span-2 first:bg-bk-primary first:text-[30px] first:text-bk-on-primary lg:min-h-[240px] lg:p-7 lg:text-[30px] lg:first:col-span-1 lg:[&:last-child:nth-child(even)]:col-span-1 lg:first:text-[38px]",
  },
  lines: {
    section: "px-5 pb-6 pt-20 lg:px-10 lg:pb-16 lg:pt-36",
    list: "mx-auto max-w-[96rem] border-t border-bk-ink/25",
    item: "border-b border-bk-ink/25 py-4 text-[27px] font-bold leading-[1.45] text-bk-ink lg:py-7 lg:text-[60px]",
  },
  sign: {
    section: "bg-bk-surface-alt px-5 py-14 lg:py-24",
    list: "mx-auto flex max-w-5xl flex-col items-center gap-3 text-center lg:gap-5",
    item: "text-balance text-[27px] font-bold leading-[1.5] text-bk-primary [&:not(:last-child)]:after:mx-auto [&:not(:last-child)]:after:mt-3 [&:not(:last-child)]:after:block [&:not(:last-child)]:after:h-2.5 [&:not(:last-child)]:after:w-2.5 [&:not(:last-child)]:after:rounded-full [&:not(:last-child)]:after:bg-current [&:not(:last-child)]:after:content-[''] lg:text-[44px] lg:[&:not(:last-child)]:after:mt-5",
  },
  band: {
    section: "mt-20 bg-bk-secondary text-bk-on-secondary lg:mt-32",
    list: "mx-auto max-w-[96rem] px-4 py-5 lg:grid lg:grid-cols-2 lg:gap-x-16 lg:px-10 lg:py-12",
    item: "border-b-[3px] border-current py-4 text-[29px] font-black leading-[1.35] last:border-0 lg:py-6 lg:text-[50px] lg:[&:nth-last-child(-n+2)]:border-0",
  },
  cells: {
    section: "bg-bk-primary p-4 text-bk-on-primary lg:p-10",
    list: "mx-auto grid max-w-[96rem] grid-cols-2 gap-[3px] border-[3px] border-current bg-current lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none",
    item: "flex min-h-[128px] items-end p-3.5 text-[22px] font-black leading-[1.45] [&:last-child:nth-child(odd)]:col-span-2 lg:min-h-[230px] lg:p-6 lg:text-[34px] lg:[&:last-child:nth-child(odd)]:col-span-1",
  },
};

function ShopPromises({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const lines = props.promises.map((p) => resolveI18n(p.label_i18n, locale).trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const d = DRAW[props.style];
  return (
    <section className={cn(d.section, flow(locale))}>
      <ul className={d.list}>
        {lines.map((l) => (
          <li key={l} className={cn("font-bk-display", d.item, props.style === "cells" && "bg-bk-primary text-bk-on-primary")}>
            {l}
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
    en: "Your payment, delivery and contact lines in large type, drawn five ways.",
    ar: "سطور الدفع والتوصيل والتواصل بخط كبير، بخمس أشكال.",
  },
  thumbnail: "/sections/shop_promises.svg",
  valid_on: ["home", "product", "category", "cart", "about"],
  schema,
  defaultProps,
  render: ShopPromises,
};

registerSection(definition);
export default definition;
