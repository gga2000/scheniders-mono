// =====================================================================
// Section — gallery_halls
// =====================================================================
// A perfume house as a colonnade. On a phone the shopper walks along it
// with a swipe, one arch after the other, the next one already in sight; on
// a computer all the arches stand side by side and the one under the
// pointer opens. The name is on the wall over the arch, the price and the
// way to take it are on the floor under it.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, urlString } from "../../../_schema";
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
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  halls: [],
};

const CSS = `
.halls{scroll-snap-type:x mandatory;overscroll-behavior-x:contain}
@supports (animation-timeline:view(inline)){@media (prefers-reduced-motion:no-preference) and (max-width:1023px){
@keyframes hall-pass{from{translate:-7% 0}to{translate:7% 0}}
.hall-photo{inset-inline:-8%;animation:hall-pass linear both;animation-timeline:view(inline)}
}}
@media (min-width:1024px){
.hall{transition:flex-grow 1000ms cubic-bezier(.3,.05,.15,1)}
.halls .hall:is(:hover,:focus-within){flex-grow:1.55}
}
@media (prefers-reduced-motion:reduce){.hall{transition:none}}
`;

function GalleryHallsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const products = chooseProducts(props.halls.map((h) => h.product_id), ctx, props.halls.length || 4);
  if (products.length === 0) return null;
  return (
    <section
      data-gallery-halls=""
      className={cn(
        "halls hide-scrollbar flex h-[min(100svh-2.25rem,54rem)] min-h-[36rem] overflow-x-auto overflow-y-hidden bg-bk-secondary text-[#fbeee2] lg:h-[min(100svh-2.25rem,62rem)] lg:overflow-hidden",
        rtl && "[direction:rtl]",
      )}
    >
      <style href="bk-gallery-halls" precedence="bk-sections">{CSS}</style>
      {products.map((p, i) => {
        const hall = props.halls.find((h) => h.product_id === p.id);
        const notes = resolveI18n(hall?.notes_i18n, locale).trim() || cardLine(p);
        const Name = i === 0 ? "h1" : "h2";
        return (
          // Narrower than the phone, so the next arch already shows.
          <article key={p.id} className={cn("hall relative h-full shrink-0 snap-center overflow-hidden lg:w-auto lg:min-w-0 lg:flex-[1_1_0]", products.length > 1 ? "w-[86vw]" : "w-full")}>
            <div className="hall-photo absolute inset-y-0 inset-x-0">
              <FillPhoto src={hall?.image_url || p.image_url || ""} alt={p.name} priority={i === 0} sizes="(min-width:1024px) 45vw, 130vw" className="object-[50%_70%]" />
            </div>
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/60 to-transparent" />
            <StoreLink href={productHref(p)} className="absolute inset-0 flex flex-col items-center px-6 pt-[max(5.5rem,13svh)] text-center">
              <Name className="font-bk-display text-[3.3rem] font-semibold leading-[1.3] lg:text-[3.6rem]">{cardName(p)}</Name>
              {notes && <p className="max-w-[17rem] text-pretty leading-relaxed opacity-90 lg:text-[1.05rem]">{notes}</p>}
            </StoreLink>
            <div className="absolute inset-x-6 bottom-6 flex items-center justify-between gap-4 border-t border-current/25 pt-4 [--bk-on-primary:#2a0a0f] [--bk-primary:#fbeee2] lg:inset-x-8 lg:bottom-9">
              <LookPrice product={p} locale={locale} className="text-xl" />
              <CardBuy product={p} locale={locale} />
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
    en: "Each product stands in a hall of its own. A swipe walks to the next one, and on a computer they stand side by side. Best with tall photos, calm at the top.",
    ar: "كل منتج بقاعة وحده. الزبون يسحب ويمشي للقاعة الثانية، وعلى الكمبيوتر كلها يم بعض. أحلى وية الصور الطويلة والفارغة من فوك.",
  },
  thumbnail: "/sections/gallery_halls.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: GalleryHallsRender,
};

registerSection(definition);
export default definition;
