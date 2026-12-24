// =====================================================================
// Section — gallery_halls
// =====================================================================
// A perfume house as a museum. On a phone every scent is a hall of its own
// that fills the screen, and the next one slides over it like a door; on a
// computer the halls stand side by side and the one under the pointer
// opens. The name hangs in the light, the rest is on the wall label: what
// it smells of, its price, and the way to take it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, FillPhoto, LookPrice, cardLine, chooseProducts, productHref } from "../shared";

const schema = z.object({
  halls: z
    .array(
      z.object({
        product_id: z.string(),
        /** A tall photo for the hall; the product's own when empty. */
        image_url: urlString.optional(),
        /** What it smells of; the product's short line when empty. */
        notes_i18n: i18nStringOptional,
      }),
    )
    .max(5),
  link_label_i18n: i18nStringSchema,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  halls: [],
  link_label_i18n: { ar: "ادخل للعطر", en: "Step closer", ku: "بچۆ ژوورەوە" },
};

const CSS = `
.hall{position:sticky;top:0}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference) and (max-width:1023px){
@keyframes hall-in{from{scale:1.18}to{scale:1}}
.hall-photo{animation:hall-in linear both;animation-timeline:view();animation-range:entry 0% entry 100%}
}}
@media (min-width:1024px){
.hall{position:relative;flex:1 1 0;transition:flex-grow 900ms cubic-bezier(.3,.05,.15,1)}
.hall-photo{position:absolute;inset:0}
.halls .hall:is(:hover,:focus-within),.halls:not(:has(.hall:is(:hover,:focus-within))) .hall:first-child{flex-grow:2.7}
.hall-label{opacity:0;translate:0 14px;transition:opacity 300ms ease,translate 500ms ease}
.halls .hall:is(:hover,:focus-within) .hall-label,.halls:not(:has(.hall:is(:hover,:focus-within))) .hall:first-child .hall-label{opacity:1;translate:0 0;transition-delay:320ms}
.hall-name{font-size:2.6rem;transition:font-size 700ms cubic-bezier(.3,.05,.15,1)}
.halls .hall:is(:hover,:focus-within) .hall-name,.halls:not(:has(.hall:is(:hover,:focus-within))) .hall:first-child .hall-name{font-size:6.5rem}
}
@media (prefers-reduced-motion:reduce){.hall,.hall-label,.hall-name{transition:none}}
`;

function GalleryHallsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const products = chooseProducts(props.halls.map((h) => h.product_id), ctx, props.halls.length || 4);
  if (products.length === 0) return null;
  return (
    <section data-gallery-halls="" className={cn("halls bg-bk-secondary text-[#fbece1] lg:flex lg:h-[min(100svh,64rem)] lg:overflow-hidden", rtl && "[direction:rtl]")}>
      <style href="bk-gallery-halls" precedence="bk-sections">{CSS}</style>
      {products.map((p, i) => {
        const hall = props.halls.find((h) => h.product_id === p.id);
        const notes = resolveI18n(hall?.notes_i18n, locale).trim() || cardLine(p);
        const Name = i === 0 ? "h1" : "h2";
        return (
          <article key={p.id} className="hall h-[100svh] min-h-[36rem] overflow-hidden lg:h-full">
            <div className="hall-photo absolute inset-0">
              <FillPhoto src={hall?.image_url || p.image_url || ""} alt={p.name} priority={i === 0} sizes="(min-width:1024px) 50vw, 100vw" />
            </div>
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[#120304]/55 to-transparent" />
            <Name className="absolute inset-x-0 top-[13%] px-4 text-center">
              <StoreLink href={productHref(p)} className="hall-name inline-block font-bk-display text-[clamp(4rem,23vw,7rem)] font-bold leading-[1.25]">
                {cardName(p)}
              </StoreLink>
            </Name>
            <div className={cn("hall-label absolute inset-x-5 bottom-7 bg-[#f3e6dc] p-5 text-[#2a0a0f] shadow-[0_18px_50px_rgb(0_0_0/0.45)] lg:inset-x-auto lg:bottom-12 lg:w-[23rem] lg:p-7", rtl ? "text-right lg:right-10" : "text-left lg:left-10")}>
              {notes && <p className="text-pretty text-lg font-semibold leading-relaxed">{notes}</p>}
              <div className="mt-3 flex items-end justify-between gap-4 border-t border-[#2a0a0f]/20 pt-3">
                <div>
                  <LookPrice product={p} locale={locale} className="text-xl" />
                  <StoreLink href={productHref(p)} className="mt-1 flex min-h-11 items-center text-sm font-semibold underline decoration-1 underline-offset-[6px]">
                    {resolveI18n(props.link_label_i18n, locale)}
                  </StoreLink>
                </div>
                <div className="[--bk-on-primary:#f3e6dc] [--bk-primary:#4a0d16] [--bk-ink:#2a0a0f]">
                  <CardBuy product={p} locale={locale} />
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "gallery_halls",
  category: "hero",
  name: { en: "Gallery halls", ar: "قاعات العرض" },
  description: {
    en: "Each product fills the screen like a hall in a museum, with its name in the light and a wall label with the price. Best with tall photos.",
    ar: "كل منتج يملي الشاشة مثل قاعة بمتحف، اسمه بالضو وبطاقة على الحايط بيها السعر. أحلى وية الصور الطويلة.",
  },
  thumbnail: "/sections/gallery_halls.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: GalleryHallsRender,
};

registerSection(definition);
export default definition;
